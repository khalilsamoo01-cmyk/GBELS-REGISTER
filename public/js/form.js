import { CLASSES, CONDUCTS, FIELD, GENDERS, MEDIUMS, RELIGIONS, STATUSES, checkStudent, formatCnic, formatDate, grKey, longDate, parseDate, sessionFor, todayPK, warningsFor } from './shared.js';
import { $, $$, box, clearErrors, documentFile, get, html, icon, input, maskCnic, maskDate, passportPhoto, raw, set, showErrors } from './ui.js';

const options = (list, value, blank = 'Choose') => html`${blank === null ? '' : html`<option value="">${blank}</option>`}${list.map((o) => html`<option ${o === value ? raw('selected') : ''}>${o}</option>`)}`;
const select = (key, list, value, blank) => html`<select id="f-${key}" name="${key}" aria-describedby="e-${key}">${options(list, value, blank)}</select>`;
export const choice = (key, items, value) => html`<div class="choice" role="radiogroup" aria-labelledby="l-${key}">${items.map(([v, label], i) => html`<label><input type="radio" name="${key}" value="${v}" ${i === 0 ? raw(`id="f-${key}"`) : ''} ${v === value ? raw('checked') : ''}><span>${label}</span></label>`)}</div>`;
export const dateBox = (key, value, { label = FIELD[key]?.label, hint = 'Day, month, year', optional } = {}) => box(key, label, input(key, formatDate(value), 'inputmode="numeric" placeholder="27-12-2016" maxlength="10" data-date'), { hint: html`<span data-words="${key}">${value ? longDate(value) : hint}</span>`, optional });

// mode: 'add' for the clerk, 'edit', 'admit' for a waiting form, 'family' for the public form
export function studentForm(mode, s = {}) {
  const family = mode === 'family'; const office = !family;
  const t = (key, attrs = '', opts = {}) => box(key, opts.label || FIELD[key].label, input(key, FIELD[key].type === 'cnic' ? formatCnic(s[key]) : s[key], attrs), opts);
  const cnic = (key, hint) => t(key, 'inputmode="numeric" placeholder="XXXXX-XXXXXXX-X" maxlength="15" data-cnic', { hint, optional: true });
  const today = todayPK();
  return html`
  ${mode === 'add' ? html`<fieldset class="part"><legend>Which student is this?</legend>
    <div class="choice tall" role="radiogroup"><label><input type="radio" name="entryType" value="current" ${s.entryType !== 'old' ? raw('checked') : ''}><span><b>New or current student</b>Studying in the school now</span></label>
    <label><input type="radio" name="entryType" value="old" ${s.entryType === 'old' ? raw('checked') : ''}><span><b>Already on the old register</b>Admitted in an earlier year, or has already left</span></label></div></fieldset>` : ''}
  <fieldset class="part"><legend>${family ? 'The child' : 'The student'}</legend>
    <div class="with-photo"><div class="boxes">
      ${office ? t('gr', 'maxlength="30" autocapitalize="characters"', { hint: 'As written in the school’s General Register. No two students can have the same number.' }) : ''}
      ${t('name', 'maxlength="120" autocapitalize="words"', { label: family ? 'Child’s full name' : undefined })}
      ${t('father', 'maxlength="120" autocapitalize="words"')}
      ${t('nameLocal', 'maxlength="120" dir="auto" class="local"', { optional: true })}
    </div>
    <div class="photo" data-box="photo"><div class="photo-frame" data-photo>${s.photoId ? html`<img data-file="${s.photoId}" alt="Photograph of the student">` : icon('photograph')}</div>
      <label class="button small quiet file-button">${icon('photograph')}<span>${s.photoId ? 'Change photograph' : 'Passport photograph'}</span><input type="file" accept="image/*" data-photo-file></label>
      <p class="error" hidden></p></div></div>
    <div class="boxes">
      <div class="box" data-box="gender"><span class="label" id="l-gender">Gender</span>${choice('gender', GENDERS.map((g) => [g, g]), s.gender)}<p class="error" id="e-gender" hidden></p></div>
      ${dateBox('dob', s.dob)}
      ${t('birthPlace', 'maxlength="120" autocapitalize="words"')}
      ${t('caste', 'maxlength="60" autocapitalize="words"')}
      ${box('religion', 'Religion', select('religion', RELIGIONS, s.religion))}
      ${box('medium', 'Medium', select('medium', MEDIUMS, s.medium))}
      ${cnic('bform', '13 digits, from the B-Form')}
      <div class="box" data-box="document"><span class="label">B-Form or birth certificate <span class="optional">if you have it</span></span>
        <label class="button quiet file-button">${icon('document')}<span data-doc-name>${s.docId ? 'On file. Choose another' : 'Add a photo or PDF'}</span><input type="file" accept="image/*,application/pdf" data-doc-file></label>
        <p class="hint">A photo is made smaller by itself. A PDF must be under 2.5 MB.</p><p class="error" hidden></p></div>
    </div></fieldset>
  <fieldset class="part"><legend>Father and home</legend><div class="boxes">
      ${cnic('cnic', '13 digits, from the father’s card')}
      ${t('contact', 'type="tel" inputmode="tel" placeholder="0300 1234567" maxlength="60"')}
      ${t('guardianContact', 'type="tel" inputmode="tel" maxlength="60"', { optional: true })}
      ${t('address', 'maxlength="240" autocapitalize="words"', { wide: true })}
    </div></fieldset>
  <fieldset class="part"><legend>${family ? 'Class wanted' : 'Admission and class'}</legend><div class="boxes">
      ${family ? box('admittedClass', 'Class the child will join', select('admittedClass', CLASSES, s.admittedClass)) : html`
      ${dateBox('admissionDate', s.admissionDate || (mode === 'edit' || s.entryType === 'old' ? '' : today))}
      ${t('session', 'maxlength="9" placeholder="2026-27"', { hint: 'The school year starts in April' })}
      ${box('admittedClass', 'Admitted in class', select('admittedClass', CLASSES, s.admittedClass), { hint: 'Does not change when the student is promoted' })}
      ${box('currentClass', 'Current class', select('currentClass', CLASSES, s.currentClass || s.admittedClass), { hint: 'Where the student studies now' })}
      ${t('section', 'maxlength="20"', { optional: true })}
      ${mode === 'edit' ? box('entryType', 'Register entry', html`<select id="f-entryType" name="entryType"><option value="current" ${s.entryType !== 'old' ? raw('selected') : ''}>Current entry</option><option value="old" ${s.entryType === 'old' ? raw('selected') : ''}>Old register entry</option></select>`) : ''}`}
    </div>
    ${mode === 'add' || mode === 'edit' ? html`<div class="boxes" data-status-boxes>
      ${box('status', 'Status', select('status', STATUSES, s.status || 'Studying', null))}
      ${dateBox('leavingDate', s.leavingDate)}
      ${t('leavingReason', 'maxlength="240"', { wide: true })}</div>` : ''}</fieldset>
  <fieldset class="part"><legend>Earlier school${office ? ' and notes' : ''}</legend><div class="boxes">
      ${t('prevSchool', 'maxlength="160" autocapitalize="words"', { optional: true })}
      ${t('prevGr', 'maxlength="30"', { optional: true })}
      ${office ? html`${t('conduct', 'maxlength="60" list="conducts"')}<datalist id="conducts">${CONDUCTS.map((c) => html`<option value="${c}">`)}</datalist>
      ${box('remarks', 'Remarks', html`<textarea id="f-remarks" name="remarks" rows="2" maxlength="600">${s.remarks || ''}</textarea>`, { wide: true })}` : ''}
    </div></fieldset>
  ${office ? html`<div class="notes" data-warnings hidden></div><div class="stop" data-duplicates hidden></div>` : html`<div class="trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>`}`;
}

export function bindMasks(el) {
  $$('[data-date]', el).forEach((i) => {
    maskDate(i); const words = $(`[data-words="${i.name}"]`, el); const plain = words?.textContent;
    const say = () => { const d = parseDate(i.value); if (words) words.textContent = d ? longDate(d) : i.value.length >= 10 ? 'This date does not exist' : /\d{4}/.test(plain) ? 'Day, month, year' : plain; };
    i.addEventListener('input', say); i.addEventListener('blur', () => { const d = parseDate(i.value); if (d) i.value = formatDate(d); say(); });
  });
  $$('[data-cnic]', el).forEach(maskCnic);
}

export function bindStudentForm(form, mode, s = {}) {
  const files = {}; const office = mode !== 'family'; let currentTouched = Boolean(s.currentClass && s.currentClass !== s.admittedClass) || mode === 'edit'; let sessionTouched = Boolean(s.session);
  bindMasks(form);
  const read = () => { const d = Object.fromEntries(new FormData(form)); for (const k of ['photo', 'document']) delete d[k]; return d; };
  const field = (n) => form.elements[n];

  if (office && !s.session && field('session') && mode !== 'edit' && s.entryType !== 'old') field('session').value = sessionFor(todayPK());
  const statusBoxes = $('[data-status-boxes]', form);
  const showParts = () => {
    if (!statusBoxes) return;
    const old = mode === 'edit' || form.elements.entryType.value === 'old';
    if (!old) field('status').value = 'Studying';
    statusBoxes.hidden = !old; const gone = field('status').value !== 'Studying';
    for (const k of ['leavingDate', 'leavingReason']) $(`[data-box="${k}"]`, form).hidden = !gone;
  };
  showParts();

  const warnings = $('[data-warnings]', form);
  const warn = () => {
    if (!warnings) return;
    const { value } = checkStudent({ ...read(), ...(mode === 'admit' ? { status: 'Studying' } : {}) }, 'old');
    const list = value.name ? warningsFor(value) : [];
    warnings.hidden = !list.length;
    set(warnings, html`${icon('warning')}<div><b>Please check. You can still save.</b><ul>${list.map((w) => html`<li>${w.text}</li>`)}</ul></div>`);
  };
  form.addEventListener('input', (e) => {
    form.dataset.dirty = '1';
    if (e.target.name === 'currentClass') currentTouched = true;
    if (e.target.name === 'session') sessionTouched = true;
    if (e.target.name === 'admittedClass' && field('currentClass') && !currentTouched) field('currentClass').value = e.target.value;
    if (e.target.name === 'admissionDate' && field('session') && !sessionTouched) { const d = parseDate(e.target.value); if (d && form.elements.entryType?.value !== 'old') field('session').value = sessionFor(d); }
    if (e.target.name === 'entryType' && mode === 'add') {
      if (e.target.value === 'old') { if (formatDate(todayPK()) === field('admissionDate').value) field('admissionDate').value = ''; if (!sessionTouched) field('session').value = ''; } else { if (!field('admissionDate').value) field('admissionDate').value = formatDate(todayPK()); if (!sessionTouched) field('session').value = sessionFor(todayPK()); }
      field('admissionDate').dispatchEvent(new Event('blur'));
    }
    if (e.target.name === 'status' && mode === 'edit') field('entryType').value = e.target.value === 'Studying' ? 'current' : 'old';
    if (['entryType', 'status'].includes(e.target.name)) showParts();
    const b = e.target.closest('.box.wrong'); if (b) { b.classList.remove('wrong'); $('.error', b).hidden = true; }
    const dup = $('[data-duplicates]', form); if (dup && ['name', 'father', 'dob'].includes(e.target.name)) { dup.hidden = true; dup.innerHTML = ''; }
    warn();
  });
  warn();

  if (office) field('gr').addEventListener('change', async () => {
    const v = field('gr').value.trim(); if (!v) return;
    const hit = (await get(`/students?q=${encodeURIComponent(v)}`).catch(() => null))?.students.find((x) => grKey(x.gr) === grKey(v) && x.id !== s.id);
    if (hit) { const b = $('[data-box="gr"]', form); b.classList.add('wrong'); const p = $('.error', b); p.textContent = `Already used by ${hit.name}, ${hit.currentClass}, ${hit.status}.`; p.hidden = false; }
  });

  const problem = (key, msg) => { const p = $(`[data-box="${key}"] .error`, form); p.textContent = msg || ''; p.hidden = !msg; };
  $('[data-photo-file]', form).addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return; problem('photo');
    try { const p = await passportPhoto(f); files.photo = p.data; set($('[data-photo]', form), html`<img src="${p.url}" alt="Chosen photograph">`); } catch (err) { problem('photo', err.message); }
  });
  $('[data-doc-file]', form).addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return; problem('document');
    try { const d = await documentFile(f); files.document = d.data; $('[data-doc-name]', form).textContent = d.name; } catch (err) { e.target.value = ''; problem('document', err.message); }
  });

  return {
    // Checks the boxes on the phone first, then sends. The server checks everything again.
    async submit(send) {
      clearErrors(form);
      const data = read(); const rule = mode === 'family' ? 'public' : mode === 'admit' || (mode === 'add' && data.entryType !== 'old') ? 'new' : 'old';
      const c = checkStudent({ ...data, ...(mode === 'admit' ? { status: 'Studying', entryType: 'current' } : {}) }, rule);
      if (!c.ok) { showErrors(form, c.errors); throw Object.assign(new Error(`${Object.keys(c.errors).length === 1 ? 'One box needs' : `${Object.keys(c.errors).length} boxes need`} fixing.`), { shown: true }); }
      const keepBoth = $('[name="keepBoth"]', form)?.checked || false;
      try { const r = await send({ student: c.value, keepBoth, photo: files.photo, document: files.document }); delete form.dataset.dirty; return r; } catch (err) {
        if (err.body?.errors) showErrors(form, err.body.errors);
        if (err.body?.duplicates) this.duplicates(err.body.duplicates);
        throw err;
      }
    },
    duplicates(list) {
      const d = $('[data-duplicates]', form); d.hidden = false;
      set(d, html`${icon('warning')}<div><b>This may be the same child twice</b>
        <p>${list.map((x) => `${x.name}, ${x.father}, born ${formatDate(x.dob) || 'date not written'}, G.R. ${x.gr}, ${x.currentClass}, ${x.status}`).join('. ')}.</p>
        <label class="tick"><input type="checkbox" name="keepBoth"><span>This is a different child. Keep both.</span></label></div>`);
      d.scrollIntoView({ block: 'center' });
    },
  };
}
