// Public Firebase web configuration. Keep local development disconnected.
const firebaseWebConfig = ["https://shopeazzy.com","https://www.shopeazzy.com"].includes(location.origin) ? {
  apiKey: "AIzaSyDKbrR8fdF62256brhOc3ifoE8W-Cvxps0",
  authDomain: "shopeazzy-ee4bd.firebaseapp.com",
  projectId: "shopeazzy-ee4bd",
  appId: "1:1062563595591:web:e250b8cf43995b7df07862"
} : null;
const phoneEnabled = false;

window.setupLogin = function(api) {
  const el = id => document.getElementById(id);
  const box = el("loginBox");
  const message = text => el("loginMessage").textContent = text;
  let sdk, auth, confirmation, captcha, busy = false, registering = false;
  el("phoneLogin").hidden = !phoneEnabled;
  const enabled = api && firebaseWebConfig?.projectId && firebaseWebConfig.apiKey &&
    firebaseWebConfig.authDomain && firebaseWebConfig.appId;

  function portrait(user, name) {
    const label = name || user?.email?.split("@")[0] || "Customer";
    el("customerName").textContent = label;
    const avatar = el("avatar");
    avatar.textContent = label.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join("").toUpperCase();
    if (!user?.photoURL) return;
    try {
      const url = new URL(user.photoURL);
      if (url.protocol !== "https:" || !/^lh[0-9]+\.googleusercontent\.com$/.test(url.hostname)) return;
      const image = new Image();
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.onload = () => avatar.replaceChildren(image);
      image.src = url.href;
    } catch { /* Keep the initials. */ }
  }
  function render() {
    const user = auth?.currentUser;
    el("accountLabel").textContent = user ? "My account" : "Sign in";
    el("loginTitle").textContent = user ? "My account" : "Welcome";
    el("providers").hidden = !!user || !auth;
    el("profilePanel").hidden = !user;
    el("guestBrowse").hidden = !!user;
    el("profileIdentity").textContent = user?.email || user?.phoneNumber || "";
    el("profileName").value = user?.displayName || "";
    if (user) portrait(user,user.displayName);
  }

  async function init() {
    if (!enabled) {
      message("Sign-in is not configured yet. You can still shop as a guest.");
      return;
    }
    message("Connecting…");
    try {
      const [app, module] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js")
      ]);
      sdk = module;
      const client = sdk.initializeAuth(app.initializeApp(firebaseWebConfig), {
        persistence:sdk.browserSessionPersistence, popupRedirectResolver:sdk.browserPopupRedirectResolver
      });
      await client.authStateReady();
      auth = client;
      render();
      message("");
      const original = auth.currentUser?.uid;
      sdk.onAuthStateChanged(auth,user => {
        if (original !== user?.uid) {
          sessionStorage.removeItem("testCheckout");
          location.reload();
        }
      });
    } catch {
      message("Sign-in unavailable. Reload to try again or continue as a guest.");
    }
  }
  const ready = init();
  el("openLogin").onclick = () => box.showModal();
  el("dismissLogin").onclick = el("guestBrowse").onclick = () => box.close();
  function clearPhone() {
    captcha?.clear();
    captcha = confirmation = null;
    el("phoneForm").reset();
    el("mobileNumber").readOnly = false;
    el("otpField").hidden = true;
    el("otpCode").required = false;
    el("sendCode").textContent = "Send OTP";
  }
  function reveal(show) {
    el("loginPassword").type = show ? "text" : "password";
    el("showPass").textContent = show ? "Hide password" : "Show password";
  }
  el("showPass").onclick = () => reveal(el("loginPassword").type==="password");
  box.onclose = () => {
    reveal(false);
    if (registering) setRegistration(false);
    if (auth?.currentUser) el("profileName").value = auth.currentUser.displayName || "";
    el("emailForm").reset();
    clearPhone();
    if (auth) message("");
  };
  async function run(fn) {
    if (!auth || busy) return;
    busy = true;
    const buttons = box.querySelectorAll("form button,#googleLogin,#phoneLogin,#logout");
    buttons.forEach(b=>b.disabled=true);
    message("Please wait…");
    try {
      message(await fn() || "");
    } catch (err) {
      const messages = {
        "auth/invalid-verification-code":"Incorrect code. Try again.",
        "auth/too-many-requests":"Too many attempts. Try again later.",
        "auth/weak-password":"Choose a stronger password.",
        "auth/popup-blocked":"Allow the Google sign-in popup and retry.",
        "auth/code-expired":"Code expired. Request another code."
      };
      if (err.code==="auth/code-expired" || !confirmation) clearPhone();
      message(messages[err.code] || "Could not complete that request. Check your details and try again.");
    } finally {
      busy = false;
      buttons.forEach(b=>b.disabled=false);
    }
  }
  el("googleLogin").onclick = () => run(async () => {
    await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider());
  });
  el("register").onclick = () => setRegistration(!registering);
  function setRegistration(value) {
    registering = value;
    reveal(false);
    el("loginTitle").textContent = registering ? "Create account" : "Welcome";
    el("resetPassword").hidden = registering;
    el("loginPassword").value = "";
    el("loginPassword").autocomplete = registering ? "new-password" : "current-password";
    el("emailForm").querySelector(".primary").textContent = registering ? "Create account" : "Sign in with email";
    el("register").textContent = registering ? "Already registered? Sign in" : "Create account";
    message("");
  };
  el("emailForm").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const action = registering ? sdk.createUserWithEmailAndPassword : sdk.signInWithEmailAndPassword;
      await action(auth,el("loginEmail").value.trim(),el("loginPassword").value);
    });
  };
  el("resetPassword").onclick = () => {
    if (el("loginEmail").reportValidity()) run(async () => {
      await sdk.sendPasswordResetEmail(auth,el("loginEmail").value.trim());
      return "If eligible, check your inbox for a reset link.";
    });
  };
  el("phoneLogin").onclick = () => {
    clearPhone();
    const phone = el("phoneForm").hidden;
    el("phoneForm").hidden = !phone;
    el("emailForm").hidden = phone;
    el("phoneLogin").textContent = phone ? "Use email" : "Use mobile OTP";
    message("");
  };
  el("phoneForm").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      if (confirmation) {
        await confirmation.confirm(el("otpCode").value);
        return;
      }
      captcha = new sdk.RecaptchaVerifier(auth,"captcha",{size:"invisible"});
      const result = await sdk.signInWithPhoneNumber(auth,"+91"+el("mobileNumber").value,captcha);
      if (!box.open) return;
      confirmation = result;
      el("mobileNumber").readOnly = true;
      el("otpField").hidden = false;
      el("otpCode").required = true;
      el("sendCode").textContent = "Verify OTP";
      el("otpCode").focus();
      return "Enter the six-digit SMS code.";
    });
  };
  el("profileForm").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const displayName = el("profileName").value.trim();
      if (!displayName) return "Enter a name.";
      await sdk.updateProfile(auth.currentUser,{displayName});
      portrait(auth.currentUser,displayName);
      return "Name saved.";
    });
  };
  el("logout").onclick = () => run(async () => { await sdk.signOut(auth); });
  for (const [id,selector] of [["profileAddresses",".address-trigger"],["profileOrders","[data-orders]"]]) {
    el(id).onclick = () => { box.close(); document.querySelector(selector).click(); };
  }
  return {async headers() {
    await ready;
    if (!auth?.currentUser) return {};
    return {Authorization:"Bearer "+await auth.currentUser.getIdToken()};
  }};
};
