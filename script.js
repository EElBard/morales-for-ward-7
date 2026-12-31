/* ── 1. Responsive Mobile Navigation Disclosure ────────────────────────── */

function initMobileNav() {
  const btn = document.getElementById('mobile-nav-toggle');
  const nav = document.getElementById('primary-nav');
  if (!btn || !nav) return;

  const mq = matchMedia('(max-width: 860px)');

  const sync = () => {
    if (mq.matches) {
      nav.hidden = btn.getAttribute('aria-expanded') !== 'true';
    } else {
      nav.hidden = false;
      btn.setAttribute('aria-expanded', 'false');
    }
  };

  sync();
  mq.addEventListener('change', sync);

  btn.addEventListener('click', () => {
    const expanded = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!expanded));
    nav.hidden = expanded;
  });

  nav.addEventListener('click', (e) => {
    if (mq.matches && e.target.closest('a')) {
      btn.setAttribute('aria-expanded', 'false');
      nav.hidden = true;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mq.matches && btn.getAttribute('aria-expanded') === 'true') {
      btn.setAttribute('aria-expanded', 'false');
      nav.hidden = true;
      btn.focus();
    }
  });
}

/* ── 2. Native <dialog> Donate Preview Modal (Modern Web Guidance) ─────── */

function initDonateDialog() {
  const dialog = document.getElementById('donate-dialog');
  if (!dialog) return;

  document.querySelectorAll('[data-open-donate]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    });
  });

  // Reset returnValue on close so stale values never persist across opens.
  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  // Fallback for browsers without native Invoker Commands (command="close").
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    dialog.querySelectorAll('button[command="close"]').forEach((closeBtn) => {
      closeBtn.addEventListener('click', () => dialog.close());
    });
  }

  // Safari fallback for <dialog closedby="any"> light dismiss (no manual Esc handler needed).
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

/* ── 3. Accessible Form Validation & Async Volunteer Submit ────────────── */

const linkError = (el, shown) => {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
};

const UserInvalidFallback = (() => {
  const dirtyState = new WeakMap();

  const updateState = (input) => {
    const isValid = input.validity.valid;
    input.classList.toggle('user-invalid-fallback', !isValid);
    input.classList.toggle('user-valid-fallback', isValid);
    input.setAttribute('aria-invalid', isValid ? 'false' : 'true');
    linkError(input, !isValid);
  };

  const handleEvent = (event) => {
    const input = event.target;
    if (event.type === 'reset') {
      const controls = input.elements || [];
      for (const control of controls) {
        dirtyState.delete(control);
        control.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        if (control.matches?.('input, select, textarea')) {
          control.setAttribute('aria-invalid', 'false');
        }
        if (control.dataset?.error) linkError(control, false);
      }
      return;
    }

    if (!input.checkValidity) return;

    if (event.type === 'invalid') {
      dirtyState.set(input, { hasInteracted: true, hasBlurred: true });
      updateState(input);
      return;
    }

    if (event.type === 'input' || event.type === 'change') {
      const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(input, state);
      if (state.hasBlurred) updateState(input);
    } else if (event.type === 'blur') {
      const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
      state.hasBlurred = true;
      dirtyState.set(input, state);
      if (state.hasInteracted) updateState(input);
    }
  };

  const init = (root) => {
    if (!root || CSS.supports('selector(:user-invalid)')) return;
    root.querySelectorAll('input, select, textarea').forEach((el) => {
      if (!el.hasAttribute('aria-invalid')) el.setAttribute('aria-invalid', 'false');
    });
    root.addEventListener('blur', handleEvent, true);
    root.addEventListener('input', handleEvent);
    root.addEventListener('change', handleEvent);
    root.addEventListener('invalid', handleEvent, true);
    root.addEventListener('reset', handleEvent, true);
  };

  return { init };
})();

function initAccessibleValidation(form) {
  if (!form) return null;

  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const defaultErrorTexts = new Map();

  form.querySelectorAll('[data-error]').forEach((el) => {
    const errEl = document.getElementById(el.dataset.error);
    if (errEl) defaultErrorTexts.set(errEl.id, errEl.textContent.replace(/^\s*Error:\s*/i, '').trim());
  });

  const restoreErrorText = (el) => {
    const errId = el.dataset?.error;
    if (!errId || !defaultErrorTexts.has(errId)) return;
    const errEl = document.getElementById(errId);
    if (!errEl) return;
    errEl.replaceChildren();
    const prefix = document.createElement('span');
    prefix.className = 'error-prefix';
    prefix.textContent = 'Error:';
    errEl.append(prefix, document.createTextNode(` ${defaultErrorTexts.get(errId)}`));
  };

  const setServerError = (el, message) => {
    if (!el) return;
    el.dataset.serverError = 'true';
    el.setAttribute('aria-invalid', 'true');
    const errId = el.dataset?.error;
    if (errId) {
      const errEl = document.getElementById(errId);
      if (errEl) {
        errEl.replaceChildren();
        const prefix = document.createElement('span');
        prefix.className = 'error-prefix';
        prefix.textContent = 'Error:';
        errEl.append(prefix, document.createTextNode(` ${message}`));
      }
      linkError(el, true);
    }
  };

  if (!supportsUserInvalid) {
    UserInvalidFallback.init(form);
    const clearServerErrors = () => {
      form.querySelectorAll('[data-server-error="true"]').forEach((el) => {
        delete el.dataset.serverError;
        restoreErrorText(el);
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
      });
    };
    form.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset?.serverError === 'true') {
        delete el.dataset.serverError;
        restoreErrorText(el);
        el.setAttribute('aria-invalid', 'false');
        linkError(el, false);
      }
    });
    return { setServerError, clearServerErrors };
  }

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.classList.add('visually-hidden');
  document.body.append(announcer);

  let announceTimer;
  let announcedField;
  const flagged = new WeakSet();
  const announced = new WeakSet();

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${el.labels[0].textContent.replace('*', '').trim()}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = `${label}${error.textContent.replace(/\s+/g, ' ').trim()}`;
    }, 450);
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea') || el.id === 'vol-website') return;
    const invalid = el.matches(':user-invalid');
    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  };

  form.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

  form.addEventListener('blur', (e) => syncAria(e.target, true), true);
  form.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset?.serverError === 'true') {
      delete el.dataset.serverError;
      restoreErrorText(el);
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
    }
    if (el.hasAttribute?.('aria-invalid')) syncAria(el);
  });
  form.addEventListener('change', (e) => syncAria(e.target, true), true);
  form.addEventListener(
    'invalid',
    (e) => {
      announced.add(e.target);
      syncAria(e.target);
    },
    true
  );
  form.addEventListener(
    'reset',
    () => {
      setTimeout(() => {
        form.querySelectorAll('input, select, textarea').forEach((el) => {
          delete el.dataset.serverError;
          restoreErrorText(el);
          syncAria(el);
        });
      });
    },
    true
  );

  const clearServerErrors = () => {
    form.querySelectorAll('[data-server-error="true"]').forEach((el) => {
      delete el.dataset.serverError;
      restoreErrorText(el);
      syncAria(el);
    });
  };

  return { setServerError, clearServerErrors };
}

function showVolunteerStatus(kind, title, detail) {
  const box = document.getElementById('vol-status');
  if (!box) return;
  box.className = `form-status form-status--${kind}`;
  box.replaceChildren();
  const strong = document.createElement('strong');
  strong.textContent = title;
  box.append(strong);
  if (detail) {
    box.append(document.createTextNode(` ${detail}`));
  }
  box.hidden = false;
}

function initVolunteerForm() {
  const form = document.getElementById('volunteer-form');
  const submitBtn = document.getElementById('vol-submit');
  if (!form || !submitBtn) return;

  const params = new URLSearchParams(location.search);
  const helpParam = (params.get('help') || '').trim().toLowerCase();
  if (helpParam) {
    const targetCheckbox = form.querySelector(`input[name="involvement"][value="${CSS.escape(helpParam)}"]`);
    if (targetCheckbox) targetCheckbox.checked = true;
  }

  if (params.get('submitted') === '1') {
    showVolunteerStatus(
      'success',
      'Sample signup received!',
      'On a live campaign site, this submission is emailed directly to the campaign inbox via Resend.'
    );
  }

  const validator = initAccessibleValidation(form);
  const defaultBtnLabel = submitBtn.textContent.trim();
  const fieldMap = {
    name: 'vol-name',
    email: 'vol-email',
    phone: 'vol-phone',
    address: 'vol-address',
    message: 'vol-message',
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const statusBox = document.getElementById('vol-status');
    if (statusBox) {
      statusBox.hidden = true;
      statusBox.textContent = '';
    }
    validator?.clearServerErrors?.();

    if (!form.reportValidity()) return;

    const fd = new FormData(form);
    const payload = {
      name: String(fd.get('name') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      sms_opt_in: Boolean(fd.get('sms_opt_in')),
      address: String(fd.get('address') || '').trim(),
      involvement: fd.getAll('involvement').map((v) => String(v)),
      message: String(fd.get('message') || '').trim(),
      website_hp: String(fd.get('website_hp') || ''),
    };

    submitBtn.disabled = true;
    submitBtn.setAttribute('aria-busy', 'true');
    submitBtn.textContent = 'Submitting…';

    try {
      const response = await fetch(form.getAttribute('action') || '/api/volunteer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 400 && data.fields && typeof data.fields === 'object') {
          let firstInvalid = null;
          const msgs = [];
          for (const [key, msg] of Object.entries(data.fields)) {
            const text = String(msg);
            msgs.push(text);
            const target = fieldMap[key] ? document.getElementById(fieldMap[key]) : null;
            if (target) {
              validator?.setServerError?.(target, text);
              if (!firstInvalid) firstInvalid = target;
            }
          }
          showVolunteerStatus('error', 'Please check your details.', msgs.join(' '));
          firstInvalid?.focus();
          return;
        }
        showVolunteerStatus('error', 'Could not send your signup.', data.error || 'Please try again.');
        return;
      }

      showVolunteerStatus(
        'success',
        data.demo ? 'Sample signup validated!' : 'Thank you for signing up!',
        data.message ||
          'On a live campaign site, this submission is emailed directly to the campaign inbox via Resend.'
      );
      form.reset();
    } catch {
      showVolunteerStatus(
        'error',
        'Network error while submitting.',
        'Please check your connection and try again.'
      );
    } finally {
      submitBtn.disabled = false;
      submitBtn.removeAttribute('aria-busy');
      submitBtn.textContent = defaultBtnLabel;
    }
  });
}

/* ── Boot ──────────────────────────────────────────────────────────────── */

initMobileNav();
initDonateDialog();
initVolunteerForm();
