"""
Receipt Classification & Extraction Pipeline:
1. PRIMARY: Groq LPU (openai/gpt-oss-120b, fallback to openai/gpt-oss-20b)
2. BACKUP: Google Gemini Flash (google-genai SDK)
3. SAFETY NET: Smart Heuristic Regex Engine (offline capable)

Validates LLM outputs with Pydantic and cross-checks totals against OCR candidate numbers.
"""
import json
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

from django.conf import settings
from groq import Groq
from google import genai
from google.genai import types as genai_types
from pydantic import BaseModel, Field

CATEGORIES = [
    'Food',
    'Travel',
    'Utilities',
    'Shopping',
    'Entertainment',
    'Healthcare',
    'Groceries',
    'Other',
]


class ParsedReceiptSchema(BaseModel):
    merchant: str = Field(default='Unknown Merchant')
    date: str = Field(default_factory=lambda: datetime.now().strftime('%Y-%m-%d'))
    total: float = Field(default=0.0, ge=0.0)
    tax: float = Field(default=0.0, ge=0.0)
    category: str = Field(default='Other')
    notes: str = Field(default='')
    confidenceScore: float = Field(default=0.95, ge=0.0, le=1.0)


def _normalize_date(date_str: Optional[str]) -> str:
    if not date_str:
        return datetime.now().strftime('%Y-%m-%d')
    cleaned = str(date_str).strip()
    if re.match(r'^\d{4}-\d{2}-\d{2}$', cleaned):
        return cleaned
    for fmt in ('%d/%m/%Y', '%d-%m-%Y', '%d/%m/%y', '%d-%m-%y', '%Y/%m/%d'):
        try:
            return datetime.strptime(cleaned, fmt).strftime('%Y-%m-%d')
        except ValueError:
            continue
    return datetime.now().strftime('%Y-%m-%d')


def heuristic_classify(raw_text: str, candidate_amounts: Optional[List[float]] = None) -> Dict[str, Any]:
    """Offline heuristic parser when cloud LLMs are unavailable or unconfigured."""
    candidate_amounts = candidate_amounts or []
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]

    # 1. Merchant detection
    merchant = 'Unknown Merchant'
    merchant_pref = next((l for l in lines if re.match(r'^merchant:\s*(.+)', l, re.I)), None)
    if merchant_pref:
        merchant = re.sub(r'^merchant:\s*', '', merchant_pref, flags=re.I).split('/')[0].strip()
    elif lines:
        skip_pattern = re.compile(
            r'order|invoice|receipt|bill|date|tax|welcome|token|gstin|phone|mob\s*:|cash|pick\s*up|paid|cashier',
            re.I,
        )
        candidate = next(
            (
                l for l in lines
                if not skip_pattern.search(l)
                and 3 <= len(l) < 50
                and not re.match(r'^[^a-zA-Z0-9]+$', l)
                and not re.match(r'^\d+$', l)
            ),
            None,
        )
        source_line = candidate or lines[0]
        merchant = re.sub(r'[^a-zA-Z0-9\s&.-]', '', source_line).strip()[:40] or 'Unknown Merchant'

    lower_full = raw_text.lower()
    store_overrides = [
        (('sign laban', 'laban'), 'Sign Laban'),
        (('swiggy',), 'Swiggy'),
        (('uber',), 'Uber'),
        (('bescom',), 'BESCOM'),
        (('starbucks',), 'Starbucks'),
        (('zomato',), 'Zomato'),
        (('reliance',), 'Reliance Digital'),
        (('amazon',), 'Amazon'),
        (('flipkart',), 'Flipkart'),
    ]
    for keys, name in store_overrides:
        if any(k in lower_full for k in keys):
            merchant = name
            break

    # 2. Date extraction
    parsed_date = datetime.now().strftime('%Y-%m-%d')
    date_match = re.search(r'\b(\d{1,2}[-./]\d{1,2}[-./]\d{2,4}|\d{4}[-./]\d{1,2}[-./]\d{1,2})\b', raw_text)
    if date_match:
        parsed_date = _normalize_date(date_match.group(0).replace('.', '/'))

    # 3. Total extraction
    total = 0.0
    grand_match = re.search(
        r'grand\s*total[^\d\n]*[¥₹$€£%]?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})|\d+)',
        raw_text,
        re.I,
    )
    if grand_match:
        total = float(grand_match.group(1).replace(',', ''))
    else:
        net_match = re.search(
            r'(?:net\s*(?:amount|payable)|total\s*(?:paid|amount|bill)|sub\s*total)[^\d\n]*[¥₹$€£%]?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})|\d+)',
            raw_text,
            re.I,
        )
        if net_match:
            total = float(net_match.group(1).replace(',', ''))
        else:
            total_line = next(
                (l for l in lines if re.search(r'total', l, re.I) and not re.search(r'total\s*qty', l, re.I) and re.search(r'\d+', l)),
                None,
            )
            if total_line:
                nums = re.findall(r'\b\d+(?:\.\d{1,2})?\b', total_line)
                if nums:
                    total = float(nums[-1])

    if total <= 5 and candidate_amounts:
        reasonable = [a for a in candidate_amounts if 10 <= a <= 50000]
        if reasonable:
            total = reasonable[0]

    # 4. Tax extraction (CGST + SGST monetary amounts after '%')
    tax = 0.0
    cgst_line = next((l for l in lines if re.search(r'cgst', l, re.I)), None)
    sgst_line = next((l for l in lines if re.search(r'sgst', l, re.I)), None)
    if cgst_line and sgst_line:
        m1 = re.search(r'%\s*(\d+(?:\.\d+)?)', cgst_line)
        m2 = re.search(r'%\s*(\d+(?:\.\d+)?)', sgst_line)
        if m1 and m2:
            tax = float(m1.group(1)) + float(m2.group(1))
        else:
            c_nums = re.findall(r'\b\d+(?:\.\d+)?\b', cgst_line)
            s_nums = re.findall(r'\b\d+(?:\.\d+)?\b', sgst_line)
            if c_nums and s_nums:
                tax = float(c_nums[-1]) + float(s_nums[-1])
    else:
        gen_tax = re.search(
            r'(?:gst|tax|vat)[^\d\n]*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})|\d+(?:\.\d{1,2})?)',
            raw_text,
            re.I,
        )
        if gen_tax:
            tax = float(gen_tax.group(1).replace(',', ''))

    # 5. Category classification
    category = 'Other'
    if re.search(r'sign\s*laban|dessert|pistachio|nutella|swiggy|zomato|starbucks|mcdonald|kfc|burger|pizza|restaurant|cafe|meal|food|dinner|lunch|breakfast|bistro|diner|coffee', lower_full):
        category = 'Food'
    elif re.search(r'uber|ola|rapido|metro|fuel|petrol|diesel|gas\s*station|parking|airline|flight|irctc|railway|toll', lower_full):
        category = 'Travel'
    elif re.search(r'bescom|electricity|water|wifi|broadband|airtel|jio|act\s*corp|gas\s*utility|bill|power', lower_full):
        category = 'Utilities'
    elif re.search(r'amazon|flipkart|myntra|zara|h&m|reliance|croma|decathlon|retail|mall|store|clothing|apparel', lower_full):
        category = 'Shopping'
    elif re.search(r'netflix|spotify|cinema|pvr|inox|movie|theatre|steam|playstation|game', lower_full):
        category = 'Entertainment'
    elif re.search(r'pharmacy|hospital|apollo|medplus|clinic|doctor|health|medicine', lower_full):
        category = 'Healthcare'
    elif re.search(r'blinkit|instamart|zepto|supermarket|dmart|grocery|vegetables|fruits|spencer', lower_full):
        category = 'Groceries'

    notes = 'Scanned receipt'
    item_match = re.search(r'(?:nutella[^\n]+|paneer[^\n]+|combo[^\n]+|[A-Za-z\s+]+\s+\d+\s+\d+(?:\.\d{2})?)', raw_text, re.I)
    if item_match:
        notes = re.sub(r'\s+', ' ', item_match.group(0)).strip()[:80]
    elif len(lines) > 2:
        notes = ' • '.join(lines[1:3])[:80]

    return {
        'merchant': merchant,
        'date': parsed_date,
        'total': round(total, 2),
        'tax': round(tax, 2),
        'category': category,
        'notes': notes,
        'aiModel': 'Smart Heuristic Engine',
        'confidenceScore': 0.90,
    }


def cross_check_total_with_ocr(llm_total: float, candidate_amounts: Optional[List[float]] = None) -> Dict[str, Any]:
    """Cross-check LLM-extracted total against OCR numbers to catch hallucinations."""
    candidate_amounts = candidate_amounts or []
    if not candidate_amounts:
        return {
            'status': 'warning',
            'matchFound': False,
            'message': 'No distinct numbers detected in OCR to verify total.',
        }

    matched = next((amt for amt in candidate_amounts if abs(amt - llm_total) <= 0.05), None)
    if matched is not None:
        return {
            'status': 'matched',
            'matchFound': True,
            'matchedAmount': matched,
            'message': f'Verified: Total ₹{llm_total} matches OCR text number ₹{matched}.',
        }

    top_candidates = ', '.join(f'₹{a}' for a in candidate_amounts[:3])
    return {
        'status': 'flagged',
        'matchFound': False,
        'closestAmounts': candidate_amounts[:3],
        'message': f'Discrepancy: Model total ₹{llm_total} was not directly found in OCR numbers. Potential OCR candidates: {top_candidates}.',
    }


def _build_prompt(raw_text: str, candidate_amounts: List[float]) -> str:
    current_year = datetime.now().year
    return f"""You are an expert financial receipt parser and classifier.
Analyze the following OCR text extracted from a real receipt and return a clean JSON object.

OCR Text:
\"\"\"
{raw_text}
\"\"\"

Extracted OCR Candidate Numbers:
{json.dumps(candidate_amounts)}

Return ONLY valid JSON with this exact structure:
{{
  "merchant": "Store or company name",
  "date": "YYYY-MM-DD",
  "total": 0.00,
  "tax": 0.00,
  "category": "One of: Food, Travel, Utilities, Shopping, Entertainment, Healthcare, Groceries, Other",
  "notes": "Short summary of items purchased",
  "confidenceScore": 0.98
}}

Rules:
1. Ensure total is a valid positive number representing the grand total payable amount (e.g. 380.00). In Indian receipts, currency symbol ₹ may be scanned by OCR as ¥, %, or Rs.
2. If CGST and SGST are both present, sum them together for the tax field (e.g. 9.05 + 9.05 = 18.10).
3. If tax is not explicitly mentioned, return 0.00.
4. Format date as YYYY-MM-DD (e.g. convert 06/11/26 to 2026-11-06). If year is ambiguous, use current year ({current_year}).
5. Extract the merchant name accurately (e.g. Sign Laban, Swiggy, Uber, etc.).
6. Choose the best matching category from: Food, Travel, Utilities, Shopping, Entertainment, Healthcare, Groceries, Other."""


def _format_llm_response(raw_json_str: str, model_label: str, candidate_amounts: List[float]) -> Dict[str, Any]:
    cleaned = re.sub(r'```json|```', '', raw_json_str or '', flags=re.I).strip()
    raw_dict = json.loads(cleaned)
    validated = ParsedReceiptSchema(**raw_dict)

    category = validated.category if validated.category in CATEGORIES else 'Other'
    total_val = round(float(validated.total), 2)
    tax_val = round(float(validated.tax), 2)
    cross_check = cross_check_total_with_ocr(total_val, candidate_amounts)

    return {
        'success': True,
        'merchant': validated.merchant or 'Unknown Merchant',
        'date': _normalize_date(validated.date),
        'total': total_val,
        'tax': tax_val,
        'category': category,
        'notes': validated.notes or '',
        'confidenceScore': round(float(validated.confidenceScore), 2),
        'aiModel': model_label,
        'crossCheck': cross_check,
    }


def classify_receipt(raw_text: str, candidate_amounts: Optional[List[float]] = None) -> Dict[str, Any]:
    """
    Main classification pipeline:
    Groq API (Primary) -> Gemini Flash (Backup) -> Smart Heuristic (Fallback).
    """
    if not raw_text or not raw_text.strip():
        return {'success': False, 'error': 'OCR text is empty'}

    candidate_amounts = candidate_amounts or []
    prompt = _build_prompt(raw_text, candidate_amounts)

    # 1. PRIMARY: Groq LPU (with strict 15s timeout so slow requests never hang threads)
    groq_key = getattr(settings, 'GROQ_API_KEY', '')
    if groq_key and groq_key.startswith('gsk_'):
        groq_client = Groq(api_key=groq_key, timeout=15.0)
        for model in ('openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile'):
            try:
                print(f'[LLM] PRIMARY: Calling Groq ({model})...')
                completion = groq_client.chat.completions.create(
                    model=model,
                    messages=[{'role': 'user', 'content': prompt}],
                    temperature=0.1,
                    response_format={'type': 'json_object'},
                )
                content = completion.choices[0].message.content
                result = _format_llm_response(content, f'Groq ({model})', candidate_amounts)
                print(f"[LLM] Groq Success ({model}): Total={result['total']}, Tax={result['tax']}")
                return result
            except Exception as exc:
                print(f'[LLM] Groq {model} failed ({str(exc)[:80]}), trying next...')

    # 2. BACKUP: Google Gemini Flash (with 15s timeout)
    gemini_key = getattr(settings, 'GEMINI_API_KEY', '')
    if gemini_key and gemini_key != 'YOUR_GEMINI_API_KEY':
        gemini_client = genai.Client(
            api_key=gemini_key,
            http_options=genai_types.HttpOptions(timeout=15000),
        )
        for model_name in ('gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-2.5-pro'):
            try:
                print(f'[LLM] BACKUP: Calling Gemini ({model_name})...')
                response = gemini_client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=genai_types.GenerateContentConfig(
                        response_mime_type='application/json',
                        temperature=0.1,
                    ),
                )
                result = _format_llm_response(response.text, f'Gemini ({model_name})', candidate_amounts)
                print(f"[LLM] Gemini Backup Success ({model_name}): Total={result['total']}, Tax={result['tax']}")
                return result
            except Exception as exc:
                print(f'[LLM] Gemini {model_name} failed ({str(exc)[:80]}), trying next...')

    # 3. SAFETY NET: Smart Heuristic Engine
    print('[LLM] Using Smart Heuristic Engine fallback.')
    classified = heuristic_classify(raw_text, candidate_amounts)
    classified['crossCheck'] = cross_check_total_with_ocr(classified['total'], candidate_amounts)
    return {'success': True, **classified}
