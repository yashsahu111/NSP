// ================= WHATSAPP (OpenWA gateway) =================
async function waStatus() {
  try { return await API('whatsapp?action=status'); } catch (e) { return null; }
}
async function waSend(to, message) {
  return await API('whatsapp?action=send', { method: 'POST', body: { to, message } });
}
async function waNotifyBooking(ownerPhone, propertyName, studentName) {
  return await API('whatsapp?action=notify-booking', { method: 'POST', body: { ownerPhone, propertyName, studentName } });
}

// Floating "Chat on WhatsApp" button
(function injectWaFab() {
  const fab = document.createElement('a');
  fab.id = 'waFab';
  fab.href = 'https://wa.me/919999999999?text=Hi%20RoomZy%2C%20I%20need%20help%20finding%20a%20PG';
  fab.target = '_blank';
  fab.rel = 'noopener';
  fab.title = 'Chat with RoomZy on WhatsApp';
  fab.innerHTML = '<i class="fa-brands fa-whatsapp"></i>';
  fab.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:9999;width:56px;height:56px;border-radius:50%;background:#25D366;color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,.3);';
  document.body.appendChild(fab);
})();

// ================= API WRAPPER =================

const API = (endpoint, options = {}) => {
  const base = '/api';
  const url = endpoint.includes('?') ? `${base}/${endpoint}` : `${base}/${endpoint}`;

  return fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  }).then(async (r) => {
    const contentType = r.headers.get('content-type');
    if (!r.ok) {
      let msg = `Error ${r.status}`;
      if (contentType && contentType.includes('application/json')) {
        try { const err = await r.json(); msg = err.error || err.message || msg; } catch(_) {}
      } else {
        msg = `Server Error: ${r.status} ${r.statusText}`;
      }
      throw Object.assign(new Error(msg), { error: msg, code: r.status });
    }
    if (contentType && contentType.includes('application/json')) {
      return await r.json();
    }
    return {};
  });
};

// ================= PG DATABASE (DEMO) =================

const properties = [];
let selectedCategory = "All";
let currentRole = "";
let currentSearch = "";
let favorites = new Set(JSON.parse(localStorage.getItem('roomzyFavs') || '[]'));

// ================= USER ACCOUNT SYSTEM =================

async function getCurrentUser() {
    const user = localStorage.getItem('roomzyUser');
    return user ? JSON.parse(user) : null;
}

async function setCurrentUser(user) {
    localStorage.setItem('roomzyUser', JSON.stringify(user));
}

let LOGIN_CONTAINER_HTML = null;

function captureLoginContainer() {
    const container = document.querySelector('.login-container');
    if (container && LOGIN_CONTAINER_HTML === null) {
        LOGIN_CONTAINER_HTML = container.innerHTML;
    }
}

function restoreLoginContainer() {
    const container = document.querySelector('.login-container');
    if (container && LOGIN_CONTAINER_HTML !== null) {
        container.innerHTML = LOGIN_CONTAINER_HTML;
    }
}

function showToast(message, type = 'success') {
    let toast = document.getElementById('roomzyToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'roomzyToast';
        toast.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:99999;padding:12px 20px;border-radius:10px;font-size:14px;font-weight:600;box-shadow:0 4px 12px rgba(0,0,0,0.15);transition:opacity .3s;';
        document.body.appendChild(toast);
    }
    toast.style.background = type === 'error' ? '#fef2f2' : '#fff5f2';
    toast.style.color = type === 'error' ? '#b91c1c' : '#E86F51';
    toast.style.border = '1px solid ' + (type === 'error' ? '#fecaca' : '#f5c2b4');
    toast.textContent = message;
    toast.style.opacity = '1';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 2500);
}

async function logout() {
    try {
        await fetch('/api/auth?action=logout', { method: 'POST', credentials: 'include' });
    } catch (_) { /* ignore network issues */ }
    if (supabaseClient) {
        try { await supabaseClient.auth.signOut(); } catch (_) {}
    }

    // Clear all storage & state
    try { localStorage.clear(); } catch (_) {}
    try { sessionStorage.clear(); } catch (_) {}
    currentRole = "";

    // Restore pristine login form markup
    restoreLoginContainer();

    closeLogin();
    updateHeaderAccount();

    showToast('You have been logged out.');
}

window.addEventListener('load', () => {
    captureLoginContainer();
    updateHeaderAccount();
    loadProperties();
    populatePopularGrid();
});

function updateHeaderAccount() {
    const btn = document.querySelector('.student-login-btn');
    if (!btn) return;
    const user = localStorage.getItem('roomzyUser') ? JSON.parse(localStorage.getItem('roomzyUser')) : null;
    if (user) {
        btn.innerHTML = `<i class="fa-regular fa-circle-user"></i> ${user.name.split(' ')[0]}`;
        btn.setAttribute('onclick', 'openAccount()');
        btn.title = 'Open my account';
    } else {
        btn.innerHTML = 'Sign in';
        btn.setAttribute('onclick', 'openLogin()');
        btn.removeAttribute('title');
    }

    // Update menu-dropdown links dynamically
    const menuDropdown = document.getElementById('menuDropdown');
    if (menuDropdown) {
        const existingAccountLinks = menuDropdown.querySelectorAll('.account-specific-link');
        existingAccountLinks.forEach(link => link.remove());

        if (user) {
            const profileLink = document.createElement('a');
            profileLink.href = '/profile.html';
            profileLink.textContent = 'My Profile / KYC';
            profileLink.className = 'account-specific-link';

            const logoutLink = document.createElement('a');
            logoutLink.href = '#';
            logoutLink.textContent = 'Logout';
            logoutLink.className = 'account-specific-link';
            logoutLink.onclick = (e) => { e.preventDefault(); logout(); };

            // Insert before the last item or append
            menuDropdown.appendChild(profileLink);
            menuDropdown.appendChild(logoutLink);

            // Also update the sign in link in menu if present
            const signInLink = Array.from(menuDropdown.children).find(el => el.textContent === 'Sign in');
            if (signInLink) signInLink.style.display = 'none';
        } else {
            const signInLink = Array.from(menuDropdown.children).find(el => el.textContent === 'Sign in');
            if (signInLink) signInLink.style.display = '';
        }
    }
}

function openAccount() {
    const user = localStorage.getItem('roomzyUser') ? JSON.parse(localStorage.getItem('roomzyUser')) : null;
    if (!user) { openLogin(); return; }
    document.getElementById('homePage').style.display = 'none';
    document.getElementById('loginPage').classList.add('show');
    document.getElementById('footer').style.display = 'none';
    document.getElementById('menuDropdown').classList.remove('show');
    showAccountDashboard(user);
    window.scrollTo(0, 0);
}

// ================= LOAD PGs FROM API =================

async function loadProperties() {
    try {
        const list = await API('properties');
        displayProperties(list);
        populatePopularGrid(list);
    } catch (e) {
        console.error('Failed to load properties', e);
        displayProperties([]);
    }
}

// ================= DISPLAY PGs =================

function displayProperties(data) {
    const grid = document.getElementById("pgGrid");
    if (!grid) return;
    grid.innerHTML = "";
    const noResults = document.getElementById("noResults");
    if (noResults) noResults.hidden = data.length !== 0;

    data.forEach(pg => {
        const card = document.createElement("div");
        card.className = "pg-card";
        card.innerHTML = `
            <div class="pg-image" onclick="openPgDetail(${pg.id})" style="cursor:pointer" title="View details">
                <img src="${pg.image}" alt="${pg.name}" loading="lazy"
                     onerror="this.onerror=null;this.src='data:image/svg+xml;utf8,<svg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'400\\' height=\\'260\\'><rect width=\\'100%\\' height=\\'100%\\' fill=\\'%23eef2f7\\'/><text x=\\'50%\\' y=\\'50%\\' dominant-baseline=\\'middle\\' text-anchor=\\'middle\\' font-family=\\'sans-serif\\' font-size=\\'14\\' fill=\\'%2394a3b8\\'>No image available</text></svg>'">
                <div class="rating">★ ${pg.rating} (${pg.reviews})</div>
                ${pg.verified ? `<div class="verified">✓ Verified</div>` : ""}
                <button class="favorite-btn" data-id="${pg.id}" onclick="toggleFavorite(event, ${pg.id})" title="Save to favorites">
                    <i class="${favorites.has(pg.id) ? 'fa-solid fa-heart' : 'fa-regular fa-heart'}"></i>
                </button>
            </div>
            <div class="pg-info" onclick="openPgDetail(${pg.id})" style="cursor:pointer" title="View details">
                <h3>${pg.name}</h3>
                <div class="pg-location"><i class="fa-solid fa-location-dot"></i> ${pg.location}</div>
                <div class="pg-amenities">${pg.amenities.map(a => `<span>✓ ${a}</span>`).join("")}</div>
                <div class="pg-bottom">
                    <div class="price">₹ ${pg.price.toLocaleString("en-IN")}<small>/month</small></div>
                    <button class="book-now-btn" onclick="event.stopPropagation(); openBookModal(${pg.id})">Book Now</button>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
}

// Populate Popular PGs grid
function populatePopularGrid(data = []) {
    const grid = document.getElementById('popularGrid');
    if (!grid) return;
    const sourceData = data.length ? data : [];
    const popularProps = sourceData.slice(0, 6);
    grid.innerHTML = popularProps.map(pg => `
        <div class="pg-card" onclick="openPgDetail(${pg.id})">
            <div class="pg-image" onclick="openPgDetail(${pg.id})" style="cursor:pointer" title="View details">
                <img src="${pg.image}" alt="${pg.name}" loading="lazy"
                     onerror="this.onerror=null;this.src='data:image/svg+xml;utf8,<svg xmlns=\\'http://www.w3.org/2000/svg\\' width=\\'400\\' height=\\'260\\'><rect width=\\'100%\\' height=\\'100%\\' fill=\\'%23eef2f7\\'/><text x=\\'50%\\' y=\\'50%\\' dominant-baseline=\\'middle\\' text-anchor=\\'middle\\' font-family=\\'sans-serif\\' font-size=\\'14\\' fill=\\'%2394a3b8\\'>No image available</text></svg>'">
                <div class="rating">★ ${pg.rating} (${pg.reviews})</div>
                ${pg.verified ? `<div class="verified">✓ Verified</div>` : ''}
                <button class="favorite-btn" data-id="${pg.id}" onclick="toggleFavorite(event, ${pg.id})" title="Save to favorites">
                    <i class="${favorites.has(pg.id) ? 'fa-solid fa-heart' : 'fa-regular fa-heart'}"></i>
                </button>
            </div>
            <div class="pg-info" onclick="openPgDetail(${pg.id})" style="cursor:pointer" title="View details">
                <h3>${pg.name}</h3>
                <div class="pg-location"><i class="fa-solid fa-location-dot"></i> ${pg.location}</div>
                <div class="pg-amenities">${pg.amenities.map(a => `<span>✓ ${a}</span>`).join('')}</div>
                <div class="pg-bottom">
                    <div class="price">₹${pg.price.toLocaleString()}<span style="font-size:11px;color:var(--gray)">/mo</span></div>
                    <div class="pg-occupancy">${pg.occupancy}</div>
                </div>
            </div>
        </div>
    `).join('');
}

// ================= SIGN IN & AUTH =================

let supabaseClient = null;
async function initSupabase() {
    if (supabaseClient !== null) return supabaseClient;
    try {
        let url = window.SUPABASE_URL;
        let key = window.SUPABASE_ANON_KEY;
        if (!url || !key || url === 'YOUR_SUPABASE_URL_HERE') {
            try {
                const cfgRes = await fetch('/api/auth?action=config');
                if (cfgRes.ok) {
                    const cfg = await cfgRes.json();
                    url = cfg.url || url;
                    key = cfg.anonKey || key;
                }
            } catch (_) {}
        }
        if (window.supabase && window.supabase.createClient && url && key && url !== 'YOUR_SUPABASE_URL_HERE') {
            supabaseClient = window.supabase.createClient(url, key);
        } else {
            supabaseClient = null;
        }
    } catch (e) {
        console.error('Supabase init failed', e);
        supabaseClient = null;
    }
    return supabaseClient;
}

// Handle OAuth callback on page load
window.addEventListener('load', async () => {
    updateHeaderAccount();
    loadProperties();
    populatePopularGrid();

    try {
        const client = await initSupabase();
        if (client) {
            const { data: { session } } = await client.auth.getSession();
            if (session) {
                handleAuthSession(session);
            }

            client.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_IN' && session) {
                    handleAuthSession(session);
                }
            });
        }
    } catch (_) {
        // Supabase is optional; normal email/password login always works
    }
});

async function handleAuthSession(session) {
    const user = session.user;
    // Sync user to our backend
    try {
        const res = await API('auth?action=sync-oauth', {
            method: 'POST',
            body: {
                email: user.email,
                name: user.user_metadata.full_name || user.email.split('@')[0],
                avatar_url: user.user_metadata.avatar_url
            }
        });
        localStorage.setItem('roomzyUser', JSON.stringify(res.user));
        localStorage.setItem('roomzyToken', res.token);
        updateHeaderAccount();
        closeLogin();
        showToast('Successfully signed in with Google!');
    } catch (e) {
        console.error('Failed to sync OAuth user', e);
    }
}

async function googleLogin() {
    const client = await initSupabase();
    if (!client) {
        alert('Google Sign-In requires Supabase configuration (SUPABASE_URL and SUPABASE_ANON_KEY). Please configure them in your environment or script.');
        return;
    }
    const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin }
    });
    if (error) alert('Google login failed: ' + error.message);
}

function openLogin() {
    const homePage = document.getElementById("homePage");
    const loginPage = document.getElementById("loginPage");
    const footer = document.getElementById("footer");
    const dropdown = document.getElementById("menuDropdown");

    if (homePage) homePage.style.display = "none";
    if (loginPage) loginPage.classList.add("show");
    if (footer) footer.style.display = "none";
    if (dropdown) dropdown.classList.remove("show");
    backToRoles();
    window.scrollTo(0, 0);
}

function closeLogin() {
    const loginPage = document.getElementById("loginPage");
    const homePage = document.getElementById("homePage");
    const footer = document.getElementById("footer");

    if (loginPage) loginPage.classList.remove("show");
    if (homePage) homePage.style.display = "block";
    if (footer) footer.style.display = "";
    window.scrollTo(0, 0);
}

function goHome() {
    closeLogin();
    const about = document.getElementById('aboutPage');
    if (about) about.hidden = true;
    const detail = document.getElementById('pgDetailPage');
    if (detail) detail.hidden = true;
    const homePage = document.getElementById('homePage');
    if (homePage) homePage.style.display = 'block';
    const footer = document.getElementById('footer');
    if (footer) footer.style.display = 'block';
    const dropdown = document.getElementById('menuDropdown');
    if (dropdown) dropdown.classList.remove('show');
    window.scrollTo(0, 0);
}

function selectRole(role) {
    currentRole = role;
    const roleSel = document.getElementById("roleSelection");
    const studentF = document.getElementById("studentForm");
    const ownerF = document.getElementById("ownerForm");
    const regF = document.getElementById("registerForm");

    if (roleSel) roleSel.hidden = true;
    if (studentF) studentF.hidden = true;
    if (ownerF) ownerF.hidden = true;
    if (regF) regF.hidden = true;

    if (role === "student" && studentF) {
        studentF.hidden = false;
    } else if (ownerF) {
        ownerF.hidden = false;
    }
}

function backToRoles() {
    const roleSel = document.getElementById("roleSelection");
    const studentF = document.getElementById("studentForm");
    const ownerF = document.getElementById("ownerForm");
    const regF = document.getElementById("registerForm");

    if (roleSel) roleSel.hidden = false;
    if (studentF) studentF.hidden = true;
    if (ownerF) ownerF.hidden = true;
    if (regF) regF.hidden = true;
    currentRole = "";
}

function showRegister(role) {
    currentRole = role;
    const studentF = document.getElementById("studentForm");
    const ownerF = document.getElementById("ownerForm");
    const roleSel = document.getElementById("roleSelection");
    const regF = document.getElementById("registerForm");

    if (studentF) studentF.hidden = true;
    if (ownerF) ownerF.hidden = true;
    if (roleSel) roleSel.hidden = true;
    if (regF) regF.hidden = false;

    const owner = role === "owner";
    const titleEl = document.getElementById("registerTitle");
    const subEl = document.getElementById("registerSubtitle");
    const extraEl = document.getElementById("ownerExtra");

    if (titleEl) titleEl.textContent = owner ? "PG Owner Registration" : "Student Registration";
    if (subEl) subEl.textContent = owner ? "Register your PG business with ROOMZY." : "Create your student account on ROOMZY.";
    if (extraEl) extraEl.hidden = true;
}

function backToLoginForm() {
    const regF = document.getElementById("registerForm");
    const ownerF = document.getElementById("ownerForm");
    const studentF = document.getElementById("studentForm");

    if (regF) regF.hidden = true;
    if (currentRole === "owner" && ownerF) {
        ownerF.hidden = false;
    } else if (studentF) {
        studentF.hidden = false;
    }
}

let pendingRegData = null;

async function requestOtp() {
    const email = document.getElementById("registerEmail").value;
    const phone = document.getElementById("registerPhone") ? document.getElementById("registerPhone").value : "";
    const btn = document.getElementById("sendOtpBtn");
    const errEl = document.getElementById("regError");
    if (errEl) errEl.textContent = "";
    const promptEl = document.getElementById("regSignInPrompt");
    if (promptEl) promptEl.style.display = "none";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (errEl) errEl.textContent = "Please enter a valid email address first.";
        else alert("Please enter a valid email address first.");
        return;
    }

    try {
        btn.disabled = true;
        btn.textContent = "Sending...";

        const res = await API('auth?action=send-otp', { method: 'POST', body: { email, phone } });
        alert("OTP sent to your email address!");

        // Cooldown timer
        btn.disabled = true;
        let timeLeft = 60;
        const timer = setInterval(() => {
            timeLeft--;
            btn.textContent = `Resend in ${timeLeft}s`;
            if (timeLeft <= 0) {
                clearInterval(timer);
                btn.disabled = false;
                btn.textContent = "Send OTP";
            }
        }, 1000);

    } catch (e) {
        console.error("Send OTP error:", e);
        const errMsg = e.error || e.message || 'Failed to send OTP.';
        if (errEl) {
            errEl.textContent = errMsg;
            if (e.code === 'ACCOUNT_EXISTS' && promptEl) {
                promptEl.style.display = 'block';
            }
        } else {
            alert(errMsg);
        }
        btn.disabled = false;
        btn.textContent = "Send OTP";
    }
}

async function handleRegister(event) {
    event.preventDefault();
    const errEl = document.getElementById("regError");
    if (errEl) errEl.textContent = "";

    const name = document.getElementById("registerName").value;
    const email = document.getElementById("registerEmail").value;
    const phone = document.getElementById("registerPhone").value;
    const password = document.getElementById("registerPassword").value;
    const confirmPassword = document.getElementById("registerConfirmPassword").value;
    const otp = document.getElementById("registerOtp").value;
    const propertyName = document.getElementById("propertyName") ? document.getElementById("propertyName").value : "";
    const propertyCity = document.getElementById("propertyCity") ? document.getElementById("propertyCity").value : "";

    if (password !== confirmPassword) {
        if (errEl) errEl.textContent = "Passwords do not match!";
        else alert("Passwords do not match!");
        return;
    }

    if (!otp || otp.length !== 6) {
        if (errEl) errEl.textContent = "Please enter a valid 6-digit OTP.";
        else alert("Please enter a valid 6-digit OTP.");
        return;
    }

    const regData = {
        name, email, phone, password, role: currentRole, otp,
        propertyName: currentRole === 'owner' ? propertyName : '',
        propertyCity: currentRole === 'owner' ? propertyCity : ''
    };

    const btn = document.getElementById("regBtn");
    try {
        btn.disabled = true;
        btn.textContent = "Creating Account...";

        // Register directly with OTP
        const res = await API('auth?action=register', {
            method: 'POST',
            body: regData
        });

        localStorage.setItem('roomzyToken', res.token);
        localStorage.setItem('roomzyUser', JSON.stringify(res.user));
        document.getElementById("registrationForm").reset();
        closeLogin();
        updateHeaderAccount();
        showAccountDashboard(res.user);
    } catch (e) {
        console.error("Registration error:", e);
        const errMsg = e.error || e.message || 'Registration failed';
        if (errEl) {
            errEl.textContent = errMsg;
            if (e.code === 'ACCOUNT_EXISTS') {
                document.getElementById('regSignInPrompt').style.display = 'block';
            }
        } else {
            alert(errMsg);
        }
    } finally {
        btn.disabled = false;
        btn.textContent = "Create Account";
    }
}

async function handleLogin(event, role) {
    event.preventDefault();
    const email = document.getElementById(`${role}Email`).value;
    const password = document.getElementById(`${role}Password`).value;

    try {
        const res = await API('auth?action=login', {
            method: 'POST',
            body: { email, password, role },
        });
        localStorage.setItem('roomzyToken', res.token);
        localStorage.setItem('roomzyUser', JSON.stringify(res.user));
        closeLogin();
        updateHeaderAccount();
        showAccountDashboard(res.user);
    } catch (e) {
        alert(e.error || 'Invalid email or password');
    }
}

function showAccountDashboard(user) {
    document.getElementById('roleSelection').hidden = true;
    document.getElementById('studentForm').hidden = true;
    document.getElementById('ownerForm').hidden = true;
    document.getElementById('registerForm').hidden = true;

    const container = document.querySelector('.login-container');
    if (!container) return;

    const initials = (user.name || 'U').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    const roleLabel = user.role === 'owner' ? 'PG Owner' : 'Student';

    container.innerHTML = `
        <style>
            .acct-wrap { font-family: 'Inter', sans-serif; }
            .acct-top { display:flex; align-items:center; justify-content:space-between; margin-bottom: 24px; }
            .acct-back { background:none; border:none; color:#E86F51; font-weight:600; font-size:14px; cursor:pointer; padding:0; }
            .acct-hero { display:flex; align-items:center; gap:16px; margin-bottom: 24px; }
            .acct-avatar {
                width:64px; height:64px; border-radius:50%; flex-shrink:0;
                background: linear-gradient(135deg,#F57655 0%,#FF9A7A 100%);
                color:#fff; display:flex; align-items:center; justify-content:center;
                font-size:24px; font-weight:800; letter-spacing:1px;
                box-shadow: 0 4px 12px rgba(232,111,81,.35);
            }
            .acct-name { margin:0; font-size:22px; font-weight:800; color:#20232b; line-height:1.2; }
            .acct-role { margin:6px 0 0; display:inline-block; font-size:11px; font-weight:700; letter-spacing:.8px; text-transform:uppercase; color:#E86F51; background:#FFF5F2; padding:3px 10px; border-radius:999px; }
            .acct-info { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:24px; }
            .acct-info-item { background:#F9FAFB; border:1px solid #EEF0F3; border-radius:12px; padding:12px 14px; min-width:0; }
            .acct-info-label { font-size:11px; font-weight:700; letter-spacing:.6px; text-transform:uppercase; color:#9CA3AF; margin-bottom:4px; }
            .acct-info-value { font-size:14px; font-weight:600; color:#20232b; word-break:break-word; }
            .acct-actions { display:flex; flex-direction:column; gap:10px; }
            .acct-btn {
                display:flex; align-items:center; justify-content:center; gap:8px;
                width:100%; padding:14px; border:none; border-radius:12px;
                font-size:15px; font-weight:700; cursor:pointer; text-decoration:none;
                transition: transform .15s, box-shadow .15s;
            }
            .acct-btn:active { transform: scale(.98); }
            .acct-btn-primary { background:#E86F51; color:#fff; box-shadow: 0 6px 16px rgba(232,111,81,.35); }
            .acct-btn-primary:hover { box-shadow: 0 8px 20px rgba(232,111,81,.45); }
            .acct-btn-ghost { background:#F3F4F6; color:#374151; }
            .acct-btn-ghost:hover { background:#E5E7EB; }
            .acct-btn-danger { background:#fff; color:#DC2626; border:1.5px solid #FECACA; }
            .acct-btn-danger:hover { background:#FEF2F2; }
            @media (max-width: 480px) {
                .acct-info { grid-template-columns:1fr; }
                .acct-avatar { width:56px; height:56px; font-size:20px; }
                .acct-name { font-size:19px; }
            }
        </style>
        <div class="acct-wrap">
            <div class="acct-top">
                <button class="acct-back" onclick="closeLogin(); restoreLoginContainer();"><i class="fa-solid fa-arrow-left"></i> Back to Home</button>
            </div>
            <div class="acct-hero">
                <div class="acct-avatar">${initials}</div>
                <div>
                    <h1 class="acct-name">Welcome, ${user.name}</h1>
                    <span class="acct-role">${roleLabel}</span>
                </div>
            </div>
            <div class="acct-info">
                <div class="acct-info-item">
                    <div class="acct-info-label"><i class="fa-regular fa-envelope"></i> Email</div>
                    <div class="acct-info-value">${user.email}</div>
                </div>
                <div class="acct-info-item">
                    <div class="acct-info-label"><i class="fa-solid fa-phone"></i> Phone</div>
                    <div class="acct-info-value">${user.phone || '—'}</div>
                </div>
            </div>
            <div class="acct-actions">
                ${user.role === 'owner' ? `
                <a href="/owner-onboarding.html" class="acct-btn acct-btn-primary">
                    <i class="fa-solid fa-building"></i> Add / Manage PG Property
                </a>` : `
                <a href="/profile.html" class="acct-btn acct-btn-primary">
                    <i class="fa-solid fa-id-card"></i> Complete Profile &amp; KYC
                </a>`}
                <button class="acct-btn acct-btn-ghost" onclick="closeLogin(); scrollToPG();">
                    <i class="fa-solid fa-magnifying-glass"></i> Explore PGs
                </button>
                <button class="acct-btn acct-btn-danger" onclick="logout()">
                    <i class="fa-solid fa-right-from-bracket"></i> Logout
                </button>
            </div>
        </div>
    `;
}

// Ensure --coral exists or fallback to brand highlight
document.documentElement.style.setProperty('--coral', '#E86F51');

// ================= MENU & SCROLL =================

function toggleMenu() {
    const dropdown = document.getElementById("menuDropdown");
    if (dropdown) dropdown.classList.toggle("show");
}

function scrollToPG() {
    closeLogin();
    const section = document.getElementById("pgSection");
    if (section) section.scrollIntoView({ behavior: "smooth" });
}

function scrollToWhyChoose() {
    const section = document.getElementById("whyChooseSection");
    if (section) section.scrollIntoView({ behavior: "smooth" });
}

function signInWithGoogle() {
    googleLogin();
}

// ================= BOOKING & DETAILS =================

function openBookModal(id) {
    fetch(`/api/properties?id=${id}`)
        .then(r => r.json())
        .then(pg => {
            const idInput = document.getElementById('bookPgId');
            const titleEl = document.getElementById('modalTitle');
            const modal = document.getElementById('bookingModal');
            if (idInput) idInput.value = id;
            if (titleEl) titleEl.textContent = `Book ${pg.name}`;
            if (modal) modal.classList.add('show');
        });
}

function closeBookModal() {
    const modal = document.getElementById('bookingModal');
    if (modal) modal.classList.remove('show');
    const form = document.getElementById('bookingForm');
    if (form) form.reset();
}

async function handleBooking(event) {
    event.preventDefault();
    const id = parseInt(document.getElementById('bookPgId').value);
    const date = document.getElementById('bookDate').value;
    const months = document.getElementById('bookMonths').value;
    const notes = document.getElementById('bookNotes').value;

    const user = await getCurrentUser();
    if (!user) {
        alert('Please log in first');
        openLogin();
        closeBookModal();
        return;
    }

    try {
        const pgRes = await fetch(`/api/properties?id=${id}`);
        const pg = await pgRes.json();

        await API('bookings', {
            method: 'POST',
            body: {
                pgId: id,
                pgName: pg.name,
                pgImage: pg.image,
                date,
                months,
                notes,
                userEmail: user.email,
                status: 'Confirmed'
            }
        });
        // Best-effort: notify the PG owner via WhatsApp (OpenWA gateway)
        if (pg.ownerPhone) {
            waNotifyBooking(pg.ownerPhone, pg.name, user.name).catch(() => {});
        }
        alert(`Successfully booked ${pg.name}!`);
        closeBookModal();
    } catch (e) {
        alert('Booking failed');
    }
}

function openPgDetail(id) {
    fetch(`/api/properties?id=${id}`)
        .then(r => r.json())
        .then(pg => {
            const content = document.getElementById('pgDetailContent');
            if (!content) return;
            content.innerHTML = `
                <div class="pg-detail-full" style="background:white; padding:30px; border-radius:16px;">
                    <h1>${pg.name}</h1>
                    <p><i class="fa-solid fa-location-dot"></i> ${pg.location}</p>
                    <img src="${pg.image}" style="width:100%; max-height:400px; object-fit:cover; border-radius:12px; margin:20px 0;">
                    <h3>Price: ₹ ${pg.price.toLocaleString()}/month</h3>
                    <p><strong>Amenities:</strong> ${pg.amenities.join(', ')}</p>
                    <button class="confirm-btn" onclick="openBookModal(${pg.id}); closePgDetail();" style="margin-top:20px;">Book Now</button>
                </div>
            `;
            const detailPage = document.getElementById('pgDetailPage');
            const homePage = document.getElementById('homePage');
            const footer = document.getElementById('footer');
            if (detailPage) detailPage.hidden = false;
            if (homePage) homePage.style.display = 'none';
            if (footer) footer.style.display = 'none';
            window.scrollTo(0, 0);
        });
}

function closePgDetail() {
    const detailPage = document.getElementById('pgDetailPage');
    const homePage = document.getElementById('homePage');
    const footer = document.getElementById('footer');
    if (detailPage) detailPage.hidden = true;
    if (homePage) homePage.style.display = 'block';
    if (footer) footer.style.display = '';
    window.scrollTo(0, 0);
}

// ================= FAVORITES =================

function toggleFavorite(event, id) {
    event.stopPropagation();
    if (favorites.has(id)) {
        favorites.delete(id);
    } else {
        favorites.add(id);
    }
    localStorage.setItem('roomzyFavs', JSON.stringify([...favorites]));
    loadProperties();
}
/* trigger deploy Sun Dec 27 15:51:21 IST 2026 */
