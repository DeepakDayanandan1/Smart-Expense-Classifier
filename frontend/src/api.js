const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const API_BASE = `${API_ORIGIN}/api/receipts`;

/**
 * Resolve uploaded/sample image URLs cleanly across Vite proxy & cross-origin prod setups
 */
export function resolveMediaUrl(path) {
  if (!path) return path;
  if (/^(https?:|blob:|data:)/i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getExportCsvUrl() {
  return `${API_BASE}/export-csv`;
}

/**
 * Fetch expenses list and category breakdown stats
 */
export async function getExpenses({ category, search, limit = 100 } = {}) {
  const params = new URLSearchParams();
  if (category && category !== 'All') params.append('category', category);
  if (search) params.append('search', search);
  if (limit) params.append('limit', limit);

  const res = await fetch(`${API_BASE}/expenses?${params.toString()}`, {
    credentials: 'include'
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Failed to fetch expenses');
  }
  return res.json();
}

/**
 * Scan receipt image: OpenCV + RapidOCR + Groq/Gemini LLM Classification
 * Returns candidate extraction for review
 */
export async function scanReceipt(formDataOrBody, isSample = false) {
  const options = isSample
    ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(formDataOrBody)
      }
    : {
        method: 'POST',
        credentials: 'include',
        body: formDataOrBody
      };

  const res = await fetch(`${API_BASE}/scan`, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Receipt scanning failed');
  }
  return res.json();
}

/**
 * Confirm and save reviewed expense to Database
 */
export async function confirmExpense(expenseData) {
  const res = await fetch(`${API_BASE}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(expenseData)
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Failed to save expense');
  }
  return res.json();
}

/**
 * Delete expense
 */
export async function deleteExpense(id) {
  const res = await fetch(`${API_BASE}/expenses/${id}`, {
    method: 'DELETE',
    credentials: 'include'
  });
  if (!res.ok) throw new Error('Failed to delete expense');
  return res.json();
}

/**
 * Update expense
 */
export async function updateExpense(id, updatedData) {
  const res = await fetch(`${API_BASE}/expenses/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updatedData)
  });
  if (!res.ok) throw new Error('Failed to update expense');
  return res.json();
}

/**
 * Fetch category budgets
 */
export async function getBudgets() {
  const res = await fetch(`${API_BASE}/budgets`, {
    credentials: 'include'
  });
  if (!res.ok) throw new Error('Failed to fetch budgets');
  return res.json();
}

/**
 * Update a category budget limit
 */
export async function updateBudget(category, monthly_limit, alert_threshold = 80) {
  const res = await fetch(`${API_BASE}/budgets/${encodeURIComponent(category)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ monthly_limit, alert_threshold })
  });
  if (!res.ok) throw new Error('Failed to update budget');
  return res.json();
}

/**
 * System health
 */
export async function getSystemHealth() {
  const res = await fetch(`${API_ORIGIN}/api/health`, {
    credentials: 'include'
  });
  if (!res.ok) throw new Error('System health check failed');
  return res.json();
}
