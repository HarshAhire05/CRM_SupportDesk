/**
 * app.js — CRM Ticketing System Frontend Logic
 * Manages view routing, API calls, and DOM rendering.
 */

const API = '/api';
let _searchTimer = null;

// ── Utility: HTML escaping (XSS prevention) ────────────────────────────────
function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ── Utility: Format ISO timestamp to locale string ─────────────────────────
function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

// ── Utility: Status badge HTML ─────────────────────────────────────────────
function badge(status) {
  const map = {
    'Open':        'bg-blue-100 text-blue-700 ring-blue-200',
    'In Progress': 'bg-amber-100 text-amber-700 ring-amber-200',
    'Closed':      'bg-emerald-100 text-emerald-700 ring-emerald-200',
  };
  const cls = map[status] || 'bg-gray-100 text-gray-600 ring-gray-200';
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ${cls}">${esc(status)}</span>`;
}

// ── Toast notification ─────────────────────────────────────────────────────
function showToast(msg, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `fixed bottom-6 right-6 text-sm px-5 py-3 rounded-xl shadow-xl transition-all duration-300 z-50 ${
    isError ? 'bg-red-700' : 'bg-gray-900'
  } text-white`;
  el.style.opacity = '1';
  el.style.transform = 'translateY(0)';
  clearTimeout(el._timer);
  el._timer = setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
  }, 3000);
}

// ══════════════════════════════════════════════════════════════════════════════
//  App namespace — view routing
// ══════════════════════════════════════════════════════════════════════════════
const App = {
  currentView: null,

  showView(view, ticketId = null) {
    ['list', 'create', 'detail'].forEach(v => {
      const el = document.getElementById(`view-${v}`);
      if (el) el.classList.add('hidden');
    });

    const target = document.getElementById(`view-${view}`);
    if (!target) return;
    target.classList.remove('hidden');
    // Retrigger animation
    target.classList.remove('fade-in');
    void target.offsetWidth;
    target.classList.add('fade-in');

    this.currentView = view;

    if (view === 'list') {
      loadTickets();
    } else if (view === 'create') {
      document.getElementById('create-ticket-form').reset();
      hideError('create-error');
    } else if (view === 'detail' && ticketId) {
      loadTicketDetail(ticketId);
    }
  },
};

// ══════════════════════════════════════════════════════════════════════════════
//  LIST VIEW
// ══════════════════════════════════════════════════════════════════════════════
async function loadTickets() {
  const search = document.getElementById('search-input').value.trim();
  const status = document.getElementById('status-filter').value;

  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status) params.set('status', status);

  const container = document.getElementById('tickets-container');
  container.innerHTML = renderSkeleton();

  try {
    const res = await fetch(`${API}/tickets?${params}`);
    if (!res.ok) throw new Error('Server error');
    const tickets = await res.json();
    container.innerHTML = tickets.length ? renderTable(tickets) : renderEmpty();
  } catch {
    container.innerHTML = `
      <div class="text-center py-16 text-red-500">
        <p class="font-medium">Could not reach the server.</p>
        <p class="text-sm text-gray-400 mt-1">Make sure <code>server.js</code> is running on port ${location.port || 3000}.</p>
      </div>`;
  }
}

function renderSkeleton() {
  return `<div class="bg-white rounded-2xl shadow overflow-hidden animate-pulse">
    ${[...Array(4)].map(() => `
      <div class="flex gap-4 px-5 py-4 border-b border-gray-100">
        <div class="h-4 bg-gray-200 rounded w-20"></div>
        <div class="h-4 bg-gray-200 rounded w-32"></div>
        <div class="h-4 bg-gray-200 rounded flex-1"></div>
        <div class="h-4 bg-gray-200 rounded w-20"></div>
      </div>`).join('')}
  </div>`;
}

function renderEmpty() {
  return `
    <div class="text-center py-20 text-gray-400">
      <svg class="mx-auto w-12 h-12 mb-4 opacity-40" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round"
          d="M9 12h6m-3-3v6M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375"/>
      </svg>
      <p class="font-medium">No tickets found</p>
      <p class="text-sm mt-1">Try adjusting your filters or
        <button onclick="App.showView('create')" class="text-blue-500 hover:underline">create a new ticket</button>.
      </p>
    </div>`;
}

function renderTable(tickets) {
  const rows = tickets.map(t => `
    <tr class="hover:bg-blue-50/40 transition cursor-pointer" onclick="App.showView('detail','${esc(t.ticket_id)}')">
      <td class="px-5 py-3.5 font-mono text-blue-600 font-semibold text-sm whitespace-nowrap">${esc(t.ticket_id)}</td>
      <td class="px-5 py-3.5 text-gray-800 text-sm">${esc(t.customer_name)}</td>
      <td class="px-5 py-3.5 text-gray-600 text-sm max-w-xs">
        <span class="line-clamp-1 block truncate">${esc(t.subject)}</span>
      </td>
      <td class="px-5 py-3.5">${badge(t.status)}</td>
      <td class="px-5 py-3.5 text-gray-400 text-xs whitespace-nowrap">${fmtDate(t.created_at)}</td>
      <td class="px-5 py-3.5 text-right">
        <span class="text-blue-500 text-xs font-medium hover:underline">View →</span>
      </td>
    </tr>`).join('');

  return `
    <div class="bg-white rounded-2xl shadow overflow-hidden">
      <table class="w-full text-sm">
        <thead class="bg-gray-50 border-b border-gray-200">
          <tr>
            <th class="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">ID</th>
            <th class="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Customer</th>
            <th class="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Subject</th>
            <th class="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
            <th class="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Created</th>
            <th class="px-5 py-3"></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">${rows}</tbody>
      </table>
      <div class="px-5 py-3 bg-gray-50 border-t border-gray-100 text-xs text-gray-400">
        ${tickets.length} ticket${tickets.length !== 1 ? 's' : ''}
      </div>
    </div>`;
}

// ══════════════════════════════════════════════════════════════════════════════
//  CREATE TICKET
// ══════════════════════════════════════════════════════════════════════════════
async function handleCreateTicket(e) {
  e.preventDefault();
  hideError('create-error');

  const body = {
    customer_name:  document.getElementById('ct-name').value.trim(),
    customer_email: document.getElementById('ct-email').value.trim(),
    subject:        document.getElementById('ct-subject').value.trim(),
    description:    document.getElementById('ct-description').value.trim(),
  };

  if (!body.customer_name || !body.customer_email || !body.subject || !body.description) {
    showError('create-error', 'All fields are required.');
    return;
  }

  const submitBtn = e.target.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting…';

  try {
    const res = await fetch(`${API}/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      showError('create-error', data.error || 'Failed to create ticket.');
      return;
    }
    showToast(`Ticket ${data.ticket_id} created!`);
    App.showView('detail', data.ticket_id);
  } catch {
    showError('create-error', 'Network error — is the server running?');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Ticket';
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  TICKET DETAIL VIEW
// ══════════════════════════════════════════════════════════════════════════════
async function loadTicketDetail(ticketId) {
  const container = document.getElementById('detail-content');
  container.innerHTML = '<p class="text-gray-400 text-sm animate-pulse">Loading ticket…</p>';

  try {
    const res = await fetch(`${API}/tickets/${encodeURIComponent(ticketId)}`);
    if (res.status === 404) {
      container.innerHTML = '<p class="text-red-500 text-sm">Ticket not found.</p>';
      return;
    }
    if (!res.ok) throw new Error();
    const ticket = await res.json();
    renderDetail(ticket);
  } catch {
    container.innerHTML = '<p class="text-red-500 text-sm">Failed to load ticket details.</p>';
  }
}

function renderDetail(t) {
  const notesHtml = t.notes && t.notes.length
    ? t.notes.map(n => `
        <div class="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3">
          <p class="text-gray-800 text-sm whitespace-pre-wrap">${esc(n.note_text)}</p>
          <p class="text-xs text-gray-400 mt-1.5">${fmtDate(n.created_at)}</p>
        </div>`).join('')
    : '<p class="text-gray-400 text-sm italic">No notes yet.</p>';

  document.getElementById('detail-content').innerHTML = `
    <!-- Ticket info card -->
    <div class="bg-white rounded-2xl shadow p-8 mb-5">
      <div class="flex items-start justify-between gap-4 mb-6">
        <div>
          <span class="font-mono text-blue-600 font-bold text-base">${esc(t.ticket_id)}</span>
          <h2 class="text-xl font-bold text-gray-900 mt-0.5 leading-snug">${esc(t.subject)}</h2>
        </div>
        <div class="shrink-0 pt-1">${badge(t.status)}</div>
      </div>

      <dl class="grid grid-cols-2 gap-x-8 gap-y-4 text-sm mb-6">
        <div>
          <dt class="text-gray-400 font-medium text-xs uppercase tracking-wider mb-0.5">Customer</dt>
          <dd class="text-gray-800">${esc(t.customer_name)}</dd>
        </div>
        <div>
          <dt class="text-gray-400 font-medium text-xs uppercase tracking-wider mb-0.5">Email</dt>
          <dd class="text-gray-800 break-all">${esc(t.customer_email)}</dd>
        </div>
        <div>
          <dt class="text-gray-400 font-medium text-xs uppercase tracking-wider mb-0.5">Created</dt>
          <dd class="text-gray-800">${fmtDate(t.created_at)}</dd>
        </div>
        <div>
          <dt class="text-gray-400 font-medium text-xs uppercase tracking-wider mb-0.5">Last Updated</dt>
          <dd class="text-gray-800">${fmtDate(t.updated_at)}</dd>
        </div>
      </dl>

      <div>
        <p class="text-gray-400 font-medium text-xs uppercase tracking-wider mb-2">Description</p>
        <div class="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
          ${esc(t.description)}
        </div>
      </div>
    </div>

    <!-- Notes card -->
    <div class="bg-white rounded-2xl shadow p-8 mb-5">
      <h3 class="text-base font-bold text-gray-800 mb-4">
        Notes
        <span class="ml-1.5 text-sm text-gray-400 font-normal">(${t.notes ? t.notes.length : 0})</span>
      </h3>
      <div id="notes-list" class="space-y-3">${notesHtml}</div>
    </div>

    <!-- Update card -->
    <div class="bg-white rounded-2xl shadow p-8">
      <h3 class="text-base font-bold text-gray-800 mb-5">Update Ticket</h3>
      <form id="update-ticket-form" novalidate class="space-y-4">

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1" for="update-status">Status</label>
          <select id="update-status"
            class="border border-gray-300 rounded-lg px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400">
            <option value="Open"        ${t.status === 'Open'        ? 'selected' : ''}>Open</option>
            <option value="In Progress" ${t.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
            <option value="Closed"      ${t.status === 'Closed'      ? 'selected' : ''}>Closed</option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1" for="update-note">Add a Note <span class="text-gray-400 font-normal">(optional)</span></label>
          <textarea id="update-note" rows="3"
            placeholder="Add a note about this ticket…"
            class="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"></textarea>
        </div>

        <div id="update-error" class="hidden text-red-600 text-sm bg-red-50 border border-red-200 rounded-lg px-4 py-2.5"></div>

        <button type="submit"
          class="bg-blue-600 text-white px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-blue-700 transition shadow-sm">
          Save Changes
        </button>
      </form>
    </div>`;

  // Attach submit handler — scoped to this ticket instance
  document.getElementById('update-ticket-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError('update-error');

    const status = document.getElementById('update-status').value;
    const notes  = document.getElementById('update-note').value;
    const btn    = e.target.querySelector('button[type="submit"]');

    btn.disabled = true;
    btn.textContent = 'Saving…';

    try {
      const res = await fetch(`${API}/tickets/${encodeURIComponent(t.ticket_id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, notes }),
      });
      const data = await res.json();
      if (!res.ok) {
        showError('update-error', data.error || 'Failed to update ticket.');
        return;
      }
      showToast('Ticket updated successfully!');
      loadTicketDetail(t.ticket_id);   // Refresh detail view
    } catch {
      showError('update-error', 'Network error — please try again.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Changes';
    }
  });
}

// ── Error helpers ──────────────────────────────────────────────────────────
function showError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideError(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

// ── Boot ───────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Create ticket form
  document.getElementById('create-ticket-form')
    .addEventListener('submit', handleCreateTicket);

  // Search with debounce
  document.getElementById('search-input').addEventListener('input', () => {
    clearTimeout(_searchTimer);
    _searchTimer = setTimeout(loadTickets, 280);
  });

  // Status filter (immediate)
  document.getElementById('status-filter').addEventListener('change', loadTickets);

  // Initial view
  App.showView('list');
});
