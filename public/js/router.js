import { fetchAuth, logout, checkAuth } from './auth.js';
import { loadPengurusOverview, loadAnggotaOverview, loadPengurusLaporan, loadAnggotaList } from './dashboard.js';
import { loadAnggotaMateri, loadPengurusMateri } from './academic.js';
import { loadAnggotaAttendance, loadSessionStatus, loadPengurusAbsensi } from './attendance.js';
import { loadAnggotaKas, loadKasReport, loadExpenses, loadQrisConfig, loadGatewayAdminPanel, openLockModalWithInvoice } from './finance.js';

export const API_BASE = '/api';

export function showView(viewId) {
  document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
  document.querySelectorAll('.view-section').forEach(sec => sec.style.display = 'none');
  const activeSec = document.getElementById(viewId);
  if (activeSec) {
    activeSec.style.display = 'block';
    activeSec.classList.add('active');
  }
}

export function toggleMobileMenu(open) {
  const navMenu = document.getElementById('navMenu');
  const backdrop = document.getElementById('navBackdrop');
  const toggle = document.getElementById('mobileToggle');
  if (!navMenu) return;
  const isOpen = typeof open === 'boolean' ? open : !navMenu.classList.contains('mobile-open');
  navMenu.classList.toggle('mobile-open', isOpen);
  if (backdrop) backdrop.classList.toggle('show', isOpen);
  if (toggle) {
    toggle.setAttribute('aria-expanded', isOpen);
    toggle.innerHTML = isOpen ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
  }
}

export function toggleAccountMenu(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const item = document.getElementById('nav-item-akun');
  if (item) {
    item.classList.toggle('active');
  }
}

export function switchNavTab(tabName, fromHash = false) {
  toggleMobileMenu(false);
  const accountItem = document.getElementById('nav-item-akun');
  if (accountItem) accountItem.classList.remove('active');

  if (!fromHash && window.location.hash !== '#' + tabName) {
    history.pushState(null, null, '#' + tabName);
  }

  const userStr = localStorage.getItem('iptek_user');
  if (!userStr) return;
  const user = JSON.parse(userStr);

  if (user.role === 'purna' && !['overview', 'materi'].includes(tabName)) {
    tabName = 'overview';
    if (window.location.hash !== '#overview') {
      history.replaceState(null, null, '#overview');
    }
  }

  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.remove('active');
    if (link.getAttribute('data-tab') === tabName) {
      link.classList.add('active');
    }
  });

  if (tabName === 'absensi') {
    checkKasAndUnlockAttendance();
    return;
  }

  switchTab(tabName, user);
}

export function switchTab(tabName, user) {
  if (!user) {
    const userStr = localStorage.getItem('iptek_user');
    if (!userStr) return;
    user = JSON.parse(userStr);
  }

  document.querySelectorAll('#main-view .tab-content').forEach(c => {
    if (c.parentElement.id === 'main-view') c.style.display = 'none';
  });

  const contentEl = document.getElementById('tab-' + tabName);
  if (contentEl) contentEl.style.display = 'block';

  const role = user.role;
  const divisi = user.divisi ? user.divisi.toLowerCase() : '';

  const isOperasional = role === 'admin' || (role === 'pengurus' && divisi.includes('operasional'));
  const isKetuaWakil = role === 'admin' || (role === 'pengurus' && (divisi.includes('ketua') || divisi.includes('wakil')));
  const isKetua = role === 'admin' || (role === 'pengurus' && divisi.includes('ketua') && !divisi.includes('wakil'));
  const isBendahara = role === 'admin' || (role === 'pengurus' && divisi.includes('bendahara'));
  const isPengurusOrAdmin = role === 'admin' || role === 'pengurus';
  const isPurna = role === 'purna';

  const el = (id) => document.getElementById(id);

  if (el('view-materi-pengurus')) el('view-materi-pengurus').style.display = isPengurusOrAdmin ? 'block' : 'none';
  if (el('view-absensi-pengurus')) el('view-absensi-pengurus').style.display = isKetuaWakil ? 'block' : 'none';
  if (el('view-kas-pengurus')) el('view-kas-pengurus').style.display = isBendahara ? 'block' : 'none';

  if (el('view-overview-pengurus')) el('view-overview-pengurus').style.display = isPengurusOrAdmin ? 'block' : 'none';
  if (el('view-overview-purna')) el('view-overview-purna').style.display = isPurna ? 'block' : 'none';
  if (el('view-overview-anggota')) el('view-overview-anggota').style.display = (!isPengurusOrAdmin && !isPurna) ? 'block' : 'none';

  // Mode toggle hanya tampil untuk Ketua UKM (bukan Wakil)
  if (el('mode-toggle-wrap')) el('mode-toggle-wrap').style.display = isKetua ? 'flex' : 'none';

  if (tabName === 'overview') {
    if (isPengurusOrAdmin) loadPengurusOverview();
    else if (!isPurna) loadAnggotaOverview();
  }
  if (tabName === 'laporan' && isPengurusOrAdmin) loadPengurusLaporan();
  if (tabName === 'materi') {
    loadAnggotaMateri();
    if (isPengurusOrAdmin) loadPengurusMateri();
  }
  if (tabName === 'absensi') {
    loadAnggotaAttendance();
    loadSessionStatus();
    if (isKetuaWakil) loadPengurusAbsensi();
  }
  if (tabName === 'kas') {
    loadAnggotaKas();
    if (isBendahara) {
      loadQrisConfig();
      loadGatewayAdminPanel();
      loadKasReport('');
      loadExpenses();
    }
  }
  if (tabName === 'anggota' && isPengurusOrAdmin) loadAnggotaList();
}

export function switchAnggotaTab(tabName) {
  switchNavTab(tabName);
}

export async function checkKasAndUnlockAttendance() {
  const userStr = localStorage.getItem('iptek_user');
  if (!userStr) return;
  const user = JSON.parse(userStr);

  const isBendahara = user.role === 'pengurus' && user.divisi && user.divisi.toLowerCase().includes('bendahara');
  if (user.role === 'admin' || isBendahara) {
    document.getElementById('qris-lock-modal').style.display = 'none';
    switchTab('absensi', user);
    return;
  }

  try {
    const res = await fetchAuth(API_BASE + '/payments/check');
    const data = await res.json();
    const modal = document.getElementById('qris-lock-modal');
    const statusText = document.getElementById('qris-modal-status-box');

    if (data.status === 'success' && data.data && data.data.hasPaid) {
      if (modal) modal.style.display = 'none';
      switchTab('absensi', user);
    } else {
      if (modal) {
        modal.style.display = 'flex';
        openLockModalWithInvoice(false);
      }
      switchTab('absensi', user);
    }
  } catch (err) {
    console.error('Kas check error:', err);
    switchTab('absensi', user);
  }
}

