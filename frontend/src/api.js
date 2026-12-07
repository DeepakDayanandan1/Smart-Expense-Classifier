const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const API_BASE = `${API_ORIGIN}/api/receipts`;

export function resolveMediaUrl(path) {
  if (!path) return path;
  if (/^(https?:|blob:|data:)/i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getExportCsvUrl() {
  return `${API_BASE}/export-csv`;
}

async function requestJson(url, options = {}) {
  const res = await fetch(url, { credentials: 'include', ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Resize overly large phone camera photos (>1800px) on the client before upload
 * so multi-user concurrent uploads stay light, fast, and never overload the server.
 */
export async function compressReceiptImage(file, maxDimension = 1800) {
  if (!file || !file.type?.startsWith('image/') || file.size < 1.2 * 1024 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width <= maxDimension && height <= maxDimension) {
        resolve(file);
        return;
      }
      const scale = Math.min(maxDimension / width, maxDimension / height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.88
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

// ========================================================
// EXPENSES & RECEIPT SCANNING
// ========================================================
export async function getExpenses({ category, search, limit = 100 } = {}) {
  const params = new URLSearchParams();
  if (category && category !== 'All') params.append('category', category);
  if (search) params.append('search', search);
  if (limit) params.append('limit', limit);
  return requestJson(`${API_BASE}/expenses?${params.toString()}`);
}

export async function scanReceipt(formDataOrBody, isSample = false) {
  const options = isSample
    ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formDataOrBody)
      }
    : {
        method: 'POST',
        body: formDataOrBody
      };
  return requestJson(`${API_BASE}/scan`, options);
}

export async function confirmExpense(expenseData) {
  return requestJson(`${API_BASE}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(expenseData)
  });
}

export async function deleteExpense(id) {
  return requestJson(`${API_BASE}/expenses/${id}`, { method: 'DELETE' });
}

export async function updateExpense(id, updatedData) {
  return requestJson(`${API_BASE}/expenses/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updatedData)
  });
}

// ========================================================
// BUDGETS & HEALTH
// ========================================================
export async function getBudgets() {
  return requestJson(`${API_BASE}/budgets`);
}

export async function updateBudget(category, monthly_limit, alert_threshold = 80) {
  return requestJson(`${API_BASE}/budgets/${encodeURIComponent(category)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ monthly_limit, alert_threshold })
  });
}

export async function getSystemHealth() {
  return requestJson(`${API_ORIGIN}/api/health`);
}

// ========================================================
// USER PROFILES
// ========================================================
export async function getProfiles() {
  return requestJson(`${API_BASE}/profiles`);
}

export async function createProfile(profileData) {
  return requestJson(`${API_BASE}/profiles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profileData)
  });
}

export async function updateProfile(id, profileData) {
  return requestJson(`${API_BASE}/profiles/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profileData)
  });
}

export async function deleteProfile(id) {
  return requestJson(`${API_BASE}/profiles/${id}`, { method: 'DELETE' });
}

// ========================================================
// TRIP GROUPS & BILL SPLITTING
// ========================================================
export async function getTripGroups() {
  return requestJson(`${API_BASE}/groups`);
}

export async function createTripGroup(groupData) {
  return requestJson(`${API_BASE}/groups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(groupData)
  });
}

export async function getTripGroupDetail(groupId) {
  return requestJson(`${API_BASE}/groups/${groupId}`);
}

export async function deleteTripGroup(groupId) {
  return requestJson(`${API_BASE}/groups/${groupId}`, { method: 'DELETE' });
}

export async function addGroupMembers(groupId, members) {
  return requestJson(`${API_BASE}/groups/${groupId}/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ members })
  });
}

export async function deleteGroupMember(groupId, memberId) {
  return requestJson(`${API_BASE}/groups/${groupId}/members/${memberId}`, { method: 'DELETE' });
}

export async function addGroupExpense(groupId, expenseData) {
  return requestJson(`${API_BASE}/groups/${groupId}/expenses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(expenseData)
  });
}

export async function deleteGroupExpense(groupId, expId) {
  return requestJson(`${API_BASE}/groups/${groupId}/expenses/${expId}`, { method: 'DELETE' });
}

export async function settleGroupBalance(groupId, settleData) {
  return requestJson(`${API_BASE}/groups/${groupId}/settle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settleData)
  });
}
