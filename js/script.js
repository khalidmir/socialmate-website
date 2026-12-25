// Social Mate - site interactions

// Header shadow once the page scrolls
(function () {
  var header = document.querySelector('header');
  if (!header) return;
  var onScroll = function () {
    header.classList.toggle('scrolled', window.scrollY > 8);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();

document.addEventListener('DOMContentLoaded', function () {
  initNavigation();
  markCurrentPage();
  preselectInquiryType();

  var contactForm = document.getElementById('contact-form');
  if (contactForm) contactForm.addEventListener('submit', handleFormSubmit);

  document.querySelectorAll('#newsletter-form').forEach(function (form) {
    form.addEventListener('submit', handleNewsletterSubmit);
  });

  var yearElement = document.getElementById('current-year');
  if (yearElement) yearElement.textContent = new Date().getFullYear();
});

// Mobile navigation
function initNavigation() {
  var hamburger = document.querySelector('.hamburger');
  var navMenu = document.querySelector('.nav-menu');
  if (!hamburger || !navMenu) return;

  var setOpen = function (open) {
    hamburger.classList.toggle('active', open);
    navMenu.classList.toggle('active', open);
    hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
    hamburger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };

  hamburger.addEventListener('click', function () {
    setOpen(!navMenu.classList.contains('active'));
  });

  navMenu.querySelectorAll('a').forEach(function (link) {
    link.addEventListener('click', function () { setOpen(false); });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && navMenu.classList.contains('active')) {
      setOpen(false);
      hamburger.focus();
    }
  });

  document.addEventListener('click', function (e) {
    if (navMenu.classList.contains('active') && !navMenu.contains(e.target) && !hamburger.contains(e.target)) {
      setOpen(false);
    }
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth >= 1024) setOpen(false);
  });
}

// aria-current on the nav link for this page
function normalizePath(path) {
  path = path.replace(/\/index(\.html)?$/, '/').replace(/\.html$/, '');
  if (path.length > 1) path = path.replace(/\/$/, '');
  return path || '/';
}

function markCurrentPage() {
  var here = normalizePath(window.location.pathname);
  document.querySelectorAll('.nav-menu a').forEach(function (link) {
    var target = normalizePath(new URL(link.getAttribute('href'), window.location.origin).pathname);
    var match = target === here || (target === '/blog' && here.indexOf('/blog/') === 0);
    if (match && !link.classList.contains('nav-cta')) link.setAttribute('aria-current', 'page');
  });
}

// /contact?type=event etc. preselects the inquiry type
function preselectInquiryType() {
  var select = document.getElementById('inquiry-type');
  if (!select) return;
  var type = new URLSearchParams(window.location.search).get('type');
  if (!type) return;
  var map = { event: 'event-interest', planning: 'event-planning', partner: 'partnership', sponsor: 'sponsorship' };
  var value = map[type] || type;
  var option = select.querySelector('option[value="' + CSS.escape(value) + '"]');
  if (option) select.value = value;
}

// Contact form
async function handleFormSubmit(e) {
  e.preventDefault();

  var form = e.target;
  var formData = new FormData(form);
  var name = formData.get('name');
  var email = formData.get('email');
  var message = formData.get('message');
  var inquiryType = formData.get('inquiry_type');

  if (!name || !email || !message || !inquiryType) {
    showFormMessage(form, 'Please fill in all required fields.', 'error');
    return;
  }

  if (!isValidEmail(email)) {
    showFormMessage(form, 'Please enter a valid email address.', 'error');
    return;
  }

  var submitBtn = form.querySelector('#submit-btn');
  var originalText = submitBtn.textContent;
  submitBtn.textContent = 'Sending...';
  submitBtn.disabled = true;

  try {
    var response = await fetch('/api/contact', { method: 'POST', body: formData });
    var data = await response.json().catch(function () { return {}; });

    if (response.ok) {
      showFormMessage(form, data.message || 'Thank you! Your message has been sent.', 'success');
      form.reset();
    } else {
      showFormMessage(form, data.error || 'An error occurred. Please try again.', 'error');
    }
  } catch (error) {
    console.error('Form submission error:', error);
    showFormMessage(form, 'An error occurred. Please try again.', 'error');
  } finally {
    submitBtn.textContent = originalText;
    submitBtn.disabled = false;
  }
}

// Newsletter form
function handleNewsletterSubmit(e) {
  e.preventDefault();

  var form = e.target;
  var input = form.querySelector('input[type="email"]');
  var email = input.value.trim();

  if (!isValidEmail(email)) {
    showNewsletterMessage(form, 'Please enter a valid email address.', false);
    input.focus();
    return;
  }

  var submitBtn = form.querySelector('button[type="submit"]');
  var originalText = submitBtn.textContent;
  submitBtn.textContent = 'Subscribing...';
  submitBtn.disabled = true;

  var payload = new FormData();
  payload.append('name', 'Newsletter subscriber');
  payload.append('email', email);
  payload.append('inquiry_type', 'Newsletter Subscription');
  payload.append('message', 'Please add this email address to the Social Mate event updates list.');

  fetch('/api/contact', { method: 'POST', body: payload })
    .then(function (response) {
      showNewsletterMessage(form, response.ok
        ? 'Thank you for subscribing! Please check your inbox for a confirmation email.'
        : 'Sorry, we could not subscribe you right now. Please try again or contact us.', response.ok);
      if (response.ok) form.reset();
    })
    .catch(function () {
      showNewsletterMessage(form, 'Sorry, we could not subscribe you right now. Please try again or contact us.', false);
    })
    .finally(function () {
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    });
}

function showNewsletterMessage(form, text, ok) {
  var existing = form.parentNode.querySelector('.newsletter-message');
  if (existing) existing.remove();

  var msg = document.createElement('div');
  msg.className = 'form-message newsletter-message ' + (ok ? 'is-success success-message' : 'is-error error-message');
  msg.setAttribute('role', ok ? 'status' : 'alert');
  msg.textContent = text;
  form.parentNode.insertBefore(msg, form);

  setTimeout(function () { msg.remove(); }, 8000);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function showFormMessage(form, message, type) {
  type = type || 'success';
  var messageEl = form.querySelector('#form-message');
  if (!messageEl) return;

  messageEl.removeAttribute('style');
  messageEl.className = 'form-message ' + (type === 'success' ? 'is-success' : 'is-error');
  messageEl.textContent = message;
  messageEl.style.display = 'block';

  if (type === 'success') {
    setTimeout(function () { messageEl.style.display = 'none'; }, 8000);
  }
}

// Legacy helper, kept for compatibility
function showSuccessMessage(form) {
  showFormMessage(form, 'Thank you! We\'ll be in touch soon.', 'success');
}
