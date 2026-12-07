import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Eye,
  X,
  PlusCircle,
  Receipt as ReceiptIcon,
  Camera,
  RefreshCw,
  CameraOff
} from 'lucide-react';
import {
  scanReceipt,
  confirmExpense,
  resolveMediaUrl,
  compressReceiptImage
} from '../api';
import SelectDropdown from './SelectDropdown';

const CATEGORIES = [
  { value: 'Food', label: 'Food & Dining', badge: 'F' },
  { value: 'Travel', label: 'Travel', badge: 'T' },
  { value: 'Utilities', label: 'Utilities', badge: 'U' },
  { value: 'Shopping', label: 'Shopping', badge: 'S' },
  { value: 'Entertainment', label: 'Entertainment', badge: 'E' },
  { value: 'Healthcare', label: 'Healthcare', badge: 'H' },
  { value: 'Groceries', label: 'Groceries', badge: 'G' },
  { value: 'Other', label: 'Other', badge: 'O' }
];

export default function UploadReceipt({
  onExpenseAdded,
  recentExpenses = [],
  currencySymbol = '₹'
}) {
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scanStep, setScanStep] = useState('');
  const [error, setError] = useState(null);

  const [reviewData, setReviewData] = useState(null);
  const [showOcrText, setShowOcrText] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [showManualModal, setShowManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({
    merchant: '',
    date: new Date().toISOString().split('T')[0],
    total: '',
    tax: '',
    category: 'Food',
    notes: ''
  });

  const [activeImagePreview, setActiveImagePreview] = useState(null);

  const fileInputRef = useRef(null);
  const nativeCameraInputRef = useRef(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [shutterFlashing, setShutterFlashing] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const closeCamera = useCallback(() => {
    stopCamera();
    setCameraOpen(false);
    setCameraError(null);
  }, [stopCamera]);

  const openCamera = () => {
    setError(null);
    setCameraError(null);
    setCameraReady(false);
    setCameraOpen(true);
  };

  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  useEffect(() => {
    if (!cameraOpen) return;
    let isMounted = true;

    const startStream = async () => {
      setCameraReady(false);
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Live camera preview is not supported in this browser. You can still use your device camera.'
        );
        return;
      }

      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        });
        if (!isMounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch (err) {
        if (!isMounted) return;
        const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
        setCameraError(
          denied
            ? 'Camera permission was denied. Allow camera access or use your device camera directly.'
            : 'Could not start camera preview. Use your device camera or upload a photo.'
        );
      }
    };

    startStream();

    return () => {
      isMounted = false;
      stopCamera();
    };
  }, [cameraOpen, facingMode, stopCamera]);

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setCameraError('Camera is initializing. Please wait a moment and try again.');
      return;
    }

    setShutterFlashing(true);
    setTimeout(() => setShutterFlashing(false), 180);

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Failed to capture photo. Please try again.');
          return;
        }
        const file = new File([blob], `receipt-capture-${Date.now()}.jpg`, {
          type: 'image/jpeg'
        });
        const objectUrl = URL.createObjectURL(file);
        closeCamera();
        processFile(file, objectUrl);
      },
      'image/jpeg',
      0.9
    );
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (file) => {
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file (JPEG, PNG, WebP).');
      return;
    }
    setError(null);
    const objectUrl = URL.createObjectURL(file);
    processFile(file, objectUrl);
  };

  const processFile = async (rawFile, localPreview) => {
    setLoading(true);
    setError(null);
    try {
      setScanStep('Preparing image & reading receipt...');
      const file = await compressReceiptImage(rawFile);
      const formData = new FormData();
      formData.append('receipt', file);

      setTimeout(() => {
        setScanStep('Extracting merchant, date, tax, and category...');
      }, 900);

      const res = await scanReceipt(formData, false);
      setLoading(false);
      setScanStep('');

      if (res.success && res.data) {
        setReviewData({
          ...res.data,
          previewUrl: localPreview || resolveMediaUrl(res.data.imageUrl)
        });
      }
    } catch (err) {
      setLoading(false);
      setScanStep('');
      setError(err.message || 'Failed to read receipt. Please try a clearer photo.');
    }
  };

  const handleTestSample = async () => {
    setError(null);
    setLoading(true);
    setScanStep('Reading sample receipt...');

    try {
      const res = await scanReceipt(
        {
          sampleReceiptPath: 'samples/sample-sign-laban.jpg',
          sampleReceiptUrl: '/samples/sample-sign-laban.jpg'
        },
        true
      );
      setLoading(false);
      setScanStep('');

      if (res.success && res.data) {
        setReviewData({
          ...res.data,
          previewUrl: resolveMediaUrl('/samples/sample-sign-laban.jpg')
        });
      }
    } catch (err) {
      setLoading(false);
      setScanStep('');
      setError(err.message || 'Failed to process sample receipt.');
    }
  };

  const handleConfirmSave = async () => {
    if (!reviewData) return;
    setIsSaving(true);
    try {
      await confirmExpense({
        merchant: reviewData.merchant,
        date: reviewData.date,
        total: parseFloat(reviewData.total),
        tax: parseFloat(reviewData.tax) || 0,
        category: reviewData.category,
        notes: reviewData.notes,
        confidenceScore: reviewData.confidenceScore,
        ocrCrosscheckStatus: reviewData.crossCheck?.status || 'matched',
        rawOcrText: reviewData.rawOcrText,
        imageUrl: reviewData.imageUrl || reviewData.previewUrl
      });

      setIsSaving(false);
      setReviewData(null);
      if (onExpenseAdded) onExpenseAdded();
    } catch (err) {
      setIsSaving(false);
      alert('Error saving expense: ' + err.message);
    }
  };

  const handleSaveManual = async (e) => {
    e.preventDefault();
    if (!manualForm.merchant || !manualForm.total) {
      alert('Please enter a merchant name and amount.');
      return;
    }
    setIsSaving(true);
    try {
      await confirmExpense({
        merchant: manualForm.merchant,
        date: manualForm.date,
        total: parseFloat(manualForm.total),
        tax: parseFloat(manualForm.tax) || 0,
        category: manualForm.category,
        notes: manualForm.notes,
        confidenceScore: 1.0,
        ocrCrosscheckStatus: 'manual',
        rawOcrText: 'Manual user entry',
        imageUrl: null
      });

      setIsSaving(false);
      setShowManualModal(false);
      setManualForm({
        merchant: '',
        date: new Date().toISOString().split('T')[0],
        total: '',
        tax: '',
        category: 'Food',
        notes: ''
      });
      if (onExpenseAdded) onExpenseAdded();
    } catch (err) {
      setIsSaving(false);
      alert('Error saving expense: ' + err.message);
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Main Upload / Capture Card */}
      <div
        className={`relative bg-white rounded-2xl border transition-colors p-5 sm:p-6 shadow-2xs ${
          dragActive
            ? 'border-[#9A7029] bg-[#FBF7EE]/60 ring-2 ring-[#B5893D]/20'
            : 'border-[#E5DFD3]'
        }`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#FBF7EE] border border-[#E6D4AD] flex items-center justify-center text-[#9A7029] shrink-0">
              {loading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#9A7029]" />
              ) : (
                <ReceiptIcon className="w-6 h-6 text-[#9A7029]" />
              )}
            </div>

            <div>
              <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#182230]">
                Record a Receipt
              </h3>
              <p className="text-sm text-stone-500 mt-0.5 max-w-lg">
                Take a photo, drop a receipt image here, or log an entry manually before saving.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full md:w-auto justify-end shrink-0">
            <button
              type="button"
              onClick={() => setShowManualModal(true)}
              className="px-4 py-2.5 rounded-xl border border-[#DDD7CC] bg-[#FAF8F4] hover:bg-stone-100 text-[#182230] text-sm font-medium flex items-center justify-center gap-1.5 transition"
            >
              <PlusCircle className="w-4 h-4 text-[#9A7029]" />
              <span>Add Manually</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl border border-[#DDD7CC] bg-white hover:bg-[#FAF8F4] text-[#182230] text-sm font-medium transition flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <UploadCloud className="w-4 h-4 text-[#9A7029]" />
              <span>Upload Photo</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={openCamera}
              className="col-span-2 sm:col-span-1 px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Camera className="w-4 h-4 text-[#E6D4AD]" />
              <span>Take Photo</span>
            </button>
          </div>
        </div>

        {loading && (
          <div className="mt-5 pt-4 border-t border-stone-100">
            <div className="flex items-center justify-between text-xs text-stone-600 mb-2">
              <span className="font-medium">{scanStep}</span>
              <span className="font-mono text-stone-400">Working...</span>
            </div>
            <div className="w-full bg-stone-100 rounded-full h-1.5 overflow-hidden">
              <div className="bg-[#182230] h-1.5 rounded-full w-2/3 animate-pulse" />
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-900">Could not read receipt</p>
              <p className="text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* Recent Receipts Strip */}
        <div className="mt-5 pt-4 border-t border-stone-100">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <span className="text-xs font-medium uppercase tracking-wider text-stone-400">
              Recent Receipts
            </span>

            {recentExpenses.length === 0 && (
              <button
                type="button"
                onClick={handleTestSample}
                disabled={loading}
                className="text-xs text-[#9A7029] hover:underline font-medium"
              >
                Try sample receipt
              </button>
            )}
          </div>

          {recentExpenses.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-[#DDD7CC] bg-[#FAF8F4]/70 text-center space-y-1">
              <p className="text-sm font-medium text-stone-600">No receipts logged yet</p>
              <p className="text-xs text-stone-400">
                Use Take Photo, Upload Photo, or Add Manually above to start tracking.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {recentExpenses.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4]/60 hover:bg-white transition flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#182230] truncate">
                        {item.merchant}
                      </div>
                      <div className="text-xs font-mono text-stone-400 mt-0.5">
                        {item.expense_date}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-white border border-[#E5DFD3] text-stone-600 shrink-0">
                      {item.category}
                    </span>
                  </div>

                  <div className="mt-3 pt-2 border-t border-stone-200/60 flex items-center justify-between">
                    <div className="font-mono text-sm font-semibold text-[#182230] tabular-nums">
                      {currencySymbol}{parseFloat(item.total).toFixed(2)}
                    </div>

                    {item.image_url && (
                      <button
                        type="button"
                        onClick={() => setActiveImagePreview(resolveMediaUrl(item.image_url))}
                        className="text-xs font-medium text-[#9A7029] hover:underline"
                      >
                        View
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* REVIEW STEP MODAL */}
      {/* ======================================================== */}
      {reviewData && (
        <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#E5DFD3] max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8E3D9] flex items-center justify-between bg-[#FAF8F4] shrink-0">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#182230]">
                  Review Extracted Receipt
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Confirm or adjust the details below before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewData(null)}
                className="p-1.5 rounded-lg hover:bg-stone-200/60 text-stone-400 hover:text-[#182230] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-5 flex flex-col gap-3">
                <span className="text-xs font-medium uppercase tracking-wider text-stone-400">
                  Receipt Image
                </span>

                <div className="rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] p-2.5 flex items-center justify-center min-h-[200px] max-h-[340px] overflow-hidden">
                  {reviewData.previewUrl ? (
                    <img
                      src={reviewData.previewUrl}
                      alt="Scanned receipt"
                      className="max-h-[320px] w-auto object-contain rounded-lg"
                    />
                  ) : (
                    <div className="text-center text-stone-400 p-6">
                      <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p className="text-xs">No image preview</p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowOcrText(!showOcrText)}
                  className="text-xs text-stone-600 hover:text-[#182230] font-medium flex items-center gap-1.5 self-start"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showOcrText ? 'Hide Extracted Text' : 'View Extracted Text'}
                </button>

                {showOcrText && (
                  <pre className="p-3 bg-[#182230] text-stone-200 text-xs font-mono rounded-xl max-h-36 overflow-y-auto whitespace-pre-wrap">
                    {reviewData.rawOcrText || 'No text recognized.'}
                  </pre>
                )}
              </div>

              <div className="md:col-span-7 flex flex-col gap-4">
                {reviewData.crossCheck?.status === 'matched' ? (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{reviewData.crossCheck.message}</span>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#FBF7EE] border border-[#E6D4AD] text-[#7D591E] text-xs sm:text-sm flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#9A7029] shrink-0 mt-0.5" />
                    <span>{reviewData.crossCheck?.message}</span>
                  </div>
                )}

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Merchant / Store
                    </label>
                    <input
                      type="text"
                      value={reviewData.merchant}
                      onChange={(e) => setReviewData({ ...reviewData, merchant: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Date
                      </label>
                      <input
                        type="date"
                        value={reviewData.date}
                        onChange={(e) => setReviewData({ ...reviewData, date: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Category
                      </label>
                      <SelectDropdown
                        value={reviewData.category}
                        onChange={(val) => setReviewData({ ...reviewData, category: val })}
                        options={CATEGORIES}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Total Amount ({currencySymbol})
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-2.5 text-sm font-mono text-stone-400">
                          {currencySymbol}
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          value={reviewData.total}
                          onChange={(e) => setReviewData({ ...reviewData, total: e.target.value })}
                          className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm font-mono font-semibold text-[#182230] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1.5">
                        Tax / GST ({currencySymbol})
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-2.5 text-sm font-mono text-stone-400">
                          {currencySymbol}
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          value={reviewData.tax}
                          onChange={(e) => setReviewData({ ...reviewData, tax: e.target.value })}
                          className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm font-mono text-stone-700 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Notes / Items
                    </label>
                    <textarea
                      rows={2}
                      value={reviewData.notes || ''}
                      onChange={(e) => setReviewData({ ...reviewData, notes: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500 resize-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#FAF8F4] border-t border-[#E8E3D9] flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setReviewData(null)}
                className="px-4 py-2 rounded-xl text-stone-600 hover:text-[#182230] text-sm font-medium transition"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmSave}
                className="px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white font-medium text-sm flex items-center gap-2 transition disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#E6D4AD]" />
                    <span>Save Expense</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MANUAL ENTRY MODAL */}
      {/* ======================================================== */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#E5DFD3] max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 mb-4">
              <h3 className="font-serif text-xl font-semibold text-[#182230]">
                Add Expense Manually
              </h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="text-stone-400 hover:text-[#182230]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManual} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Merchant / Store *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Corner Bakery, Metro, Market"
                  value={manualForm.merchant}
                  onChange={(e) => setManualForm({ ...manualForm, merchant: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">Date</label>
                  <input
                    type="date"
                    value={manualForm.date}
                    onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">Category</label>
                  <SelectDropdown
                    value={manualForm.category}
                    onChange={(val) => setManualForm({ ...manualForm, category: val })}
                    options={CATEGORIES}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Total ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="380.00"
                    value={manualForm.total}
                    onChange={(e) => setManualForm({ ...manualForm, total: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm font-mono font-semibold text-[#182230]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Tax ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={manualForm.tax}
                    onChange={(e) => setManualForm({ ...manualForm, tax: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm font-mono text-stone-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">Notes</label>
                <input
                  type="text"
                  placeholder="Optional description"
                  value={manualForm.notes}
                  onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-4 py-2 text-sm text-stone-500 hover:text-[#182230]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CAMERA CAPTURE MODAL */}
      {/* ======================================================== */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-[#0B1119]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-[#182230] border border-stone-700 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col text-white">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm text-white">Take Receipt Photo</h3>
                <p className="text-xs text-stone-300">
                  Center the receipt inside the frame
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleFacingMode}
                  title="Switch camera"
                  className="p-2 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 transition"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={closeCamera}
                  className="p-2 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative bg-black flex items-center justify-center min-h-[300px] sm:min-h-[400px] max-h-[60vh] overflow-hidden">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />

              {shutterFlashing && (
                <div className="absolute inset-0 bg-white pointer-events-none z-30" />
              )}

              {cameraReady && !cameraError && (
                <div className="absolute inset-0 pointer-events-none p-6 z-10">
                  <div className="w-full h-full border border-[#E6D4AD]/60 border-dashed rounded-xl" />
                </div>
              )}

              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 bg-[#182230]/90 flex flex-col items-center justify-center gap-3 p-6 z-20">
                  <Loader2 className="w-7 h-7 text-[#E6D4AD] animate-spin" />
                  <p className="text-xs text-stone-300">Starting camera...</p>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 bg-[#182230]/95 flex flex-col items-center justify-center gap-4 p-6 text-center z-20">
                  <CameraOff className="w-8 h-8 text-[#E6D4AD]" />
                  <p className="text-xs text-stone-200 max-w-xs leading-relaxed">{cameraError}</p>
                  <div className="flex flex-col sm:flex-row gap-2 w-full max-w-xs">
                    <button
                      type="button"
                      onClick={() => {
                        closeCamera();
                        nativeCameraInputRef.current?.click();
                      }}
                      className="w-full px-4 py-2 rounded-xl bg-[#B5893D] hover:bg-[#9A7029] text-white text-xs font-medium"
                    >
                      Use Device Camera
                    </button>
                    <button
                      type="button"
                      onClick={closeCamera}
                      className="w-full px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-stone-200 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#101823] border-t border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  closeCamera();
                  nativeCameraInputRef.current?.click();
                }}
                className="text-xs text-stone-300 hover:text-white"
              >
                Device Camera
              </button>

              <button
                type="button"
                disabled={!cameraReady || shutterFlashing}
                onClick={capturePhoto}
                className="p-1.5 rounded-full border-2 border-[#E6D4AD]/60 hover:border-[#E6D4AD] transition disabled:opacity-40"
                title="Capture"
              >
                <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center">
                  <Camera className="w-5 h-5 text-[#182230]" />
                </div>
              </button>

              <button
                type="button"
                onClick={closeCamera}
                className="text-xs text-stone-300 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Inspection Modal */}
      {activeImagePreview && (
        <div className="fixed inset-0 z-50 bg-[#182230]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-[#E5DFD3]">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h4 className="font-serif text-lg font-semibold text-[#182230]">Receipt Photo</h4>
              <button
                type="button"
                onClick={() => setActiveImagePreview(null)}
                className="text-stone-500 hover:text-[#182230] text-xs px-2.5 py-1 rounded-lg hover:bg-stone-100"
              >
                Close
              </button>
            </div>
            <div className="py-4 flex items-center justify-center max-h-[70vh] overflow-auto">
              <img
                src={activeImagePreview}
                alt="Receipt Document"
                className="max-h-[60vh] object-contain rounded-xl border border-[#E5DFD3]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
