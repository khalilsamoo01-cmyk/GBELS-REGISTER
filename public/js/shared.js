// Rules shared by the server and the browser. One place for fields, classes, dates and checks.

export const SCHOOL = {
  short: 'GBELS Gul Hassan Samoo',
  full: 'Government Boys Elementary Lower School',
  village: 'Village Gul Hassan Samoo',
  semis: '404060070',
  uc: 'Khaghan',
  taluka: 'Mirpur Sakro',
  district: 'Thatta',
  province: 'Sindh',
  signatory: 'Khalil Ahmed',
};
SCHOOL.place = `UC ${SCHOOL.uc}, Taluka ${SCHOOL.taluka}, District ${SCHOOL.district}, ${SCHOOL.province}`;

export const CLASSES = ['Katchi', 'Class I', 'Class II', 'Class III', 'Class IV', 'Class V', 'Class VI', 'Class VII', 'Class VIII'];
export const STATUSES = ['Studying', 'Left', 'Migrated', 'Struck off'];
export const RELIGIONS = ['Islam', 'Hinduism', 'Christianity', 'Sikhism', 'Other'];
export const MEDIUMS = ['Sindhi', 'Urdu', 'English'];
export const GENDERS = ['Boy', 'Girl'];
export const CONDUCTS = ['Excellent', 'Very good', 'Good', 'Satisfactory'];
export const ENTRY_TYPES = { current: 'Current entry', old: 'Old register entry' };
export const classNo = (c) => CLASSES.indexOf(c);

// Rough ages for each class. A child outside the band gets a warning, never a refusal.
export const AGE_BANDS = {
  'Katchi': [3, 6], 'Class I': [5, 8], 'Class II': [6, 9], 'Class III': [7, 10], 'Class IV': [8, 11],
  'Class V': [9, 12], 'Class VI': [10, 14], 'Class VII': [11, 15], 'Class VIII': [12, 16],
};

export const MAX_DOC_BYTES = 2.5 * 1024 * 1024;

// key, label, type, and the other headings we accept for the same column in an Excel file.
export const FIELDS = [
  { key: 'gr', label: 'G.R. number', type: 'text', max: 30, aliases: ['gr', 'grno', 'grnumber', 'grnum', 'generalregister', 'generalregisterno', 'generalregisternumber', 'generalregno', 'registerno', 'registernumber', 'regno', 'admissionno', 'admissionnumber'] },
  { key: 'name', label: 'Full name', type: 'text', max: 120, aliases: ['name', 'studentname', 'studentsname', 'nameofstudent', 'nameofthestudent', 'nameofpupil', 'pupilname', 'childname', 'nameofchild', 'studentfullname'] },
  { key: 'nameLocal', label: 'Name in Sindhi or Urdu', type: 'text', max: 120, aliases: ['sindhiname', 'urduname', 'nameinsindhi', 'nameinurdu', 'namesindhi', 'nameurdu', 'namesindhiurdu', 'localname'] },
  { key: 'father', label: 'Father’s name', type: 'text', max: 120, aliases: ['father', 'fathername', 'fathersname', 'nameoffather', 'fathersfullname', 'so', 'sonof', 'fatherguardianname', 'parentname'] },
  { key: 'gender', label: 'Gender', type: 'gender', aliases: ['sex', 'boygirl'] },
  { key: 'dob', label: 'Date of birth', type: 'date', aliases: ['dob', 'birthdate', 'dateofbirthinfigures', 'dbirth', 'born'] },
  { key: 'birthPlace', label: 'Place of birth', type: 'text', max: 120, aliases: ['birthplace', 'placeofbirth'] },
  { key: 'caste', label: 'Caste', type: 'text', max: 60, aliases: ['cast', 'surname', 'qoum', 'qaum', 'tribe'] },
  { key: 'religion', label: 'Religion', type: 'religion', aliases: ['faith'] },
  { key: 'medium', label: 'Medium', type: 'medium', aliases: ['mediumofinstruction', 'language'] },
  { key: 'bform', label: 'B-Form number', type: 'cnic', aliases: ['bform', 'bformno', 'crc', 'crcno', 'childcnic', 'bformcrc', 'bformcnic', 'studentcnic'] },
  { key: 'cnic', label: 'Father’s CNIC', type: 'cnic', aliases: ['cnic', 'cnicno', 'cnicnumber', 'fathercnic', 'fatherscnicno', 'fathercnicno', 'fathercnicnumber', 'nic', 'fathernic', 'cnicoffather', 'parentcnic'] },
  { key: 'contact', label: 'Contact number', type: 'phone', max: 60, aliases: ['contact', 'contactno', 'mobile', 'mobileno', 'mobilenumber', 'phone', 'phoneno', 'phonenumber', 'cell', 'cellno', 'fathercontact', 'fathercontactno'] },
  { key: 'guardianContact', label: 'Guardian contact', type: 'phone', max: 60, aliases: ['guardiancontactno', 'guardiancontactnumber', 'guardianphone', 'guardianmobile', 'othercontact', 'secondcontact'] },
  { key: 'address', label: 'Address or mohalla', type: 'text', max: 240, aliases: ['address', 'mohalla', 'residence', 'village', 'addressmohalla', 'homeaddress'] },
  { key: 'admissionDate', label: 'Date of admission', type: 'date', aliases: ['admissiondate', 'doa', 'admdate', 'dateofadm', 'admitteddate', 'dateadmitted', 'admissionon'] },
  { key: 'session', label: 'Academic session', type: 'session', aliases: ['session', 'academicyear', 'schoolsession', 'schoolyear'] },
  { key: 'admittedClass', label: 'Admitted in class', type: 'class', aliases: ['admittedclass', 'classadmitted', 'classofadmission', 'admissionclass', 'classinwhichadmitted', 'admissioninclass', 'admittedto', 'classatadmission'] },
  { key: 'currentClass', label: 'Current class', type: 'class', aliases: ['class', 'presentclass', 'classnow', 'nowinclass', 'studyinginclass', 'grade', 'leavingclass', 'classleft'] },
  { key: 'section', label: 'Section', type: 'text', max: 20, aliases: ['sec'] },
  { key: 'status', label: 'Status', type: 'status', aliases: ['studentstatus', 'presentstatus', 'currentstatus'] },
  { key: 'leavingDate', label: 'Leaving date', type: 'date', aliases: ['dateofleaving', 'leftdate', 'dateleft', 'lefton', 'dateofleavingschool', 'dol', 'withdrawaldate', 'dateofwithdrawal'] },
  { key: 'leavingReason', label: 'Reason for leaving', type: 'text', max: 240, aliases: ['reason', 'leavingreason', 'reasonofleaving', 'causeofleaving'] },
  { key: 'prevSchool', label: 'Previous school', type: 'text', max: 160, aliases: ['lastschool', 'lastschoolattended', 'previousschoolname', 'formerschool'] },
  { key: 'prevGr', label: 'Previous G.R. number', type: 'text', max: 30, aliases: ['previousgr', 'previousgrno', 'prevgr', 'prevgrno', 'lastgr', 'lastgrno', 'oldgrno'] },
  { key: 'conduct', label: 'Conduct', type: 'text', max: 60, aliases: ['character', 'behaviour', 'generalconduct'] },
  { key: 'remarks', label: 'Remarks', type: 'text', max: 600, aliases: ['remark', 'note', 'notes', 'comments'] },
  { key: 'entryType', label: 'Register entry', type: 'entry', aliases: ['entrytype', 'entry', 'registertype', 'oldorcurrent', 'typeofentry'] },
];
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
export const headingKey = (s) => String(s ?? '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
export const HEADINGS = (() => {
  const map = new Map();
  for (const f of FIELDS) { map.set(headingKey(f.label), f.key); for (const a of f.aliases) if (!map.has(a)) map.set(a, f.key); }
  return map;
})();

/* ---------- text ---------- */
export const clean = (v) => String(v ?? '').normalize('NFC').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();
const latinDigits = (s) => s.replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660);
export const digits = (v) => latinDigits(String(v ?? '')).replace(/\D/g, '');

// Same letters typed on different keyboards should match: Arabic, Urdu and Sindhi forms of k, y and h.
export const fold = (v) => latinDigits(clean(v)).toLowerCase()
  .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
  .replace(/[كڪ]/g, 'ک').replace(/[يىېۍ]/g, 'ی').replace(/[هةۀەۂ]/g, 'ہ').replace(/[أإآٱ]/g, 'ا')
  .replace(/['’`.\-_/,()]/g, ' ').replace(/\s+/g, ' ').trim();

export const grKey = (v) => { const s = latinDigits(clean(v)).toUpperCase().replace(/\s+/g, ''); return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s; };
export const dupKey = (s) => `${fold(s.name)}|${fold(s.father)}|${s.dob || ''}`;
export const formatCnic = (v) => { const d = digits(v); return d.length === 13 ? `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}` : (v || ''); };

/* ---------- dates: kept as 2016-12-27, shown as 27-12-2016 ---------- */
const pad = (n, w = 2) => String(n).padStart(w, '0');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const realDate = (y, m, d) => {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1) return null;
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
};
// Returns '' for blank, null when it cannot be read, or the stored form.
export function parseDate(v) {
  if (v instanceof Date) return Number.isNaN(+v) ? null : realDate(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  const s = latinDigits(clean(v));
  if (!s || /^[-–—.]+$/.test(s)) return '';
  let m = s.match(/^(\d{4})[-/. ](\d{1,2})[-/. ](\d{1,2})(?:[T ].*)?$/);
  if (m) return realDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/);
  if (m) return realDate(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[-/., ]+([a-z]{3,9})\.?[-/., ]+(\d{4})$/i);
  if (m) { const i = MONTHS.findIndex((n) => n.toLowerCase().startsWith(m[2].toLowerCase().slice(0, 3))); return i < 0 ? null : realDate(+m[3], i + 1, +m[1]); }
  return null;
}
export const formatDate = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('-') : '');
export const longDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
export const todayPK = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
export const timePK = (iso) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year}, ${p.hour}:${p.minute}\u00a0${(p.dayPeriod || '').toLowerCase()}`;
};

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const DAY_WORDS = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth', 'Twenty-first', 'Twenty-second', 'Twenty-third', 'Twenty-fourth', 'Twenty-fifth', 'Twenty-sixth', 'Twenty-seventh', 'Twenty-eighth', 'Twenty-ninth', 'Thirtieth', 'Thirty-first'];
const under100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10].toLowerCase()}` : ''));
export function dateInWords(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const rest = y % 100;
  const year = y >= 2000
    ? `Two thousand${rest ? ` ${under100(rest).toLowerCase()}` : ''}`
    : `Nineteen ${rest === 0 ? 'hundred' : rest < 10 ? `hundred ${ONES[rest].toLowerCase()}` : under100(rest).toLowerCase()}`;
  return `${DAY_WORDS[d]} ${MONTHS[m - 1]}, ${year}`;
}

/* ---------- school session: starts in April ---------- */
export const sessionFor = (iso) => { const [y, m] = iso.split('-').map(Number); const s = m >= 4 ? y : y - 1; return `${s}-${pad((s + 1) % 100)}`; };
export function parseSession(v) {
  const s = latinDigits(clean(v));
  if (!s) return '';
  const m = s.match(/^(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/);
  if (m) { const a = +m[1]; const b = m[2].length === 4 ? +m[2] : +m[2]; if ((m[2].length === 4 ? b === a + 1 : b === (a + 1) % 100) && a >= 1900 && a < 2100) return `${a}-${pad((a + 1) % 100)}`; }
  return null;
}

/* ---------- words that mean one of our choices ---------- */
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8 };
const WORD = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8 };
export function parseClass(v) {
  let s = latinDigits(clean(v)).toLowerCase();
  if (!s || /^[-–—.]+$/.test(s)) return '';
  if (/^(class\s*)?(kat?ch+[iy]|kacchi|katchi class|kachi class|ڪچي|کچی)$/.test(s)) return 'Katchi';
  s = s.replace(/^(class|grade|std|standard|cls)\b[\s.:\-]*/, '').replace(/[\s.\-]*(class|grade)$/, '').replace(/(st|nd|rd|th)$/, (x, _g, at) => (/\d/.test(s[at - 1] || '') || /^\d/.test(s) ? '' : x)).trim();
  const n = /^[1-8]$/.test(s) ? +s : ROMAN[s] || WORD[s];
  return n ? CLASSES[n] : null;
}
const pick = (table) => (v) => { const s = headingKey(v); if (!s) return clean(v) ? null : ''; for (const [out, words] of table) if (words.includes(s)) return out; return null; };
export const parseStatus = pick([
  ['Studying', ['studying', 'active', 'present', 'current', 'enrolled', 'inschool', 'continue', 'continuing', 'regular']],
  ['Left', ['left', 'leaved', 'schoolleft', 'slc', 'passedout', 'completed', 'withdrawn']],
  ['Migrated', ['migrated', 'migration', 'transferred', 'transfer', 'shifted']],
  ['Struck off', ['struckoff', 'struck', 'strikeoff', 'nameremoved', 'dropped', 'dropout', 'droppedout']],
]);
export const parseGender = pick([['Boy', ['boy', 'boys', 'm', 'male', 'b']], ['Girl', ['girl', 'girls', 'f', 'female', 'g']]]);
export const parseReligion = pick([
  ['Islam', ['islam', 'muslim', 'moslem']], ['Hinduism', ['hinduism', 'hindu']], ['Christianity', ['christianity', 'christian']],
  ['Sikhism', ['sikhism', 'sikh']], ['Other', ['other', 'others']]]);
export const parseMedium = pick([['Sindhi', ['sindhi', 's']], ['Urdu', ['urdu', 'u']], ['English', ['english', 'e']]]);
export const parseEntry = pick([['current', ['current', 'currententry', 'new', 'newentry', 'neworcurrentstudent']], ['old', ['old', 'oldentry', 'oldregister', 'oldregisterentry', 'alreadyontheoldregister']]]);

/* ---------- ages ---------- */
export function ageOn(dob, on) {
  if (!dob || !on) return null;
  const [y, m, d] = dob.split('-').map(Number); const [Y, M, D] = on.split('-').map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
}
export function ageNote(dob, on, cls, when) {
  const band = AGE_BANDS[cls]; const age = ageOn(dob, on);
  if (!band || age === null || age < 0 || (age >= band[0] && age <= band[1])) return '';
  return `Age ${when} is ${age}. ${cls} is usually ${band[0]} to ${band[1]}. Check the date of birth and the class.`;
}
export function warningsFor(s, today = todayPK()) {
  const out = [];
  const atAdmission = ageNote(s.dob, s.admissionDate, s.admittedClass, 'on the admission date');
  if (atAdmission) out.push({ key: 'age', text: atAdmission });
  if (s.status === 'Studying') {
    const now = ageNote(s.dob, today, s.currentClass, 'today');
    if (now && !(atAdmission && s.admittedClass === s.currentClass)) out.push({ key: 'ageNow', text: now });
  }
  if (!s.bform) out.push({ key: 'bform', text: 'B-Form number is blank.' });
  if (!s.cnic) out.push({ key: 'cnic', text: 'Father’s CNIC is blank.' });
  return out;
}
export const missingPapers = (s) => (s.status !== 'Studying' ? [] : [!s.bform && 'B-Form number', !s.docId && 'B-Form scan', !s.cnic && 'Father’s CNIC'].filter(Boolean));

/* ---------- checking one student ---------- */
const READERS = { class: parseClass, status: parseStatus, gender: parseGender, religion: parseReligion, medium: parseMedium, entry: parseEntry, session: parseSession, date: parseDate };
export const HELP = {
  date: 'Write the date as day-month-year, for example 27-12-2016.',
  cnic: 'This number must have 13 digits.',
  session: 'Write the session like 2026-27.',
  class: 'Choose Katchi or Class I to Class VIII.',
  status: 'Choose Studying, Left, Migrated or Struck off.',
};
// Reads one value for a field. Returns { value } or { error }.
export function readField(f, raw) {
  if (READERS[f.type]) {
    const value = READERS[f.type](raw);
    return value === null ? { error: HELP[f.type] || 'Choose one from the list.' } : { value };
  }
  if (f.type === 'cnic') {
    if (!clean(raw) || /^[-–—.0 ]+$/.test(clean(raw))) return { value: '' };
    const d = digits(raw);
    return d.length === 13 ? { value: d } : { error: HELP.cnic };
  }
  if (f.type === 'phone') {
    const s = latinDigits(clean(raw));
    if (!s || /^[-–—. ]+$/.test(s)) return { value: '' };
    const d = digits(s);
    if (/^3\d{9}$/.test(s)) return { value: `0${s}` }; // Excel drops the first zero
    return d.length < 7 || s.length > f.max ? { error: 'Write the full number, for example 0300 1234567.' } : { value: s };
  }
  const value = clean(raw);
  return value.length > (f.max || 200) ? { error: `Keep this under ${f.max} letters.` } : { value };
}

// mode: 'new' (new or current student), 'old' (old register, edits and Excel), 'public' (family form)
export function checkStudent(input, mode = 'old', today = todayPK()) {
  const value = {}; const errors = {};
  for (const f of FIELDS) {
    const r = readField(f, input[f.key]);
    if (r.error) { errors[f.key] = r.error; value[f.key] = ''; } else value[f.key] = r.value;
  }
  if (mode === 'public') { value.currentClass = value.admittedClass; value.status = 'Studying'; value.entryType = 'current'; }
  if (!value.status && !errors.status) value.status = 'Studying';
  if (!value.entryType) value.entryType = value.status === 'Studying' ? 'current' : 'old';
  if (!errors.admittedClass && !errors.currentClass) {
    if (!value.admittedClass) value.admittedClass = value.currentClass;
    if (!value.currentClass) value.currentClass = value.admittedClass;
  }
  if (value.status === 'Studying') { value.leavingDate = ''; value.leavingReason = ''; delete errors.leavingDate; }

  const need = {
    new: ['gr', 'name', 'father', 'gender', 'dob', 'admissionDate', 'admittedClass', 'currentClass'],
    old: ['gr', 'name', 'father', 'admittedClass', 'currentClass'],
    public: ['name', 'father', 'gender', 'dob', 'admittedClass', 'contact'],
  }[mode];
  for (const k of need) if (!value[k] && !errors[k]) errors[k] = `${FIELD[k].label} is needed.`;
  if (value.status !== 'Studying' && !value.leavingDate && !errors.leavingDate) errors.leavingDate = `Write the leaving date. A student marked ${value.status} must have one.`;

  const nextYear = `${+today.slice(0, 4) + 1}${today.slice(4)}`;
  if (value.dob && value.dob > today) errors.dob = 'This date of birth has not happened yet.';
  if (value.admissionDate && value.admissionDate > nextYear) errors.admissionDate = 'This admission date is too far ahead. Check the year.';
  if (value.leavingDate && value.leavingDate > nextYear) errors.leavingDate = 'This leaving date is too far ahead. Check the year.';
  if (value.dob && value.admissionDate && value.admissionDate <= value.dob) errors.admissionDate = 'The admission date is before the date of birth.';
  if (value.admissionDate && value.leavingDate && value.leavingDate < value.admissionDate) errors.leavingDate = 'The leaving date is before the admission date.';
  return { value, errors, ok: Object.keys(errors).length === 0 };
}

export const showValue = (key, v) => {
  const t = FIELD[key]?.type;
  if (t === 'date') return formatDate(v);
  if (t === 'cnic') return formatCnic(v);
  if (t === 'entry') return ENTRY_TYPES[v] || '';
  return v || '';
};
export const childOf = (g) => (g === 'Boy' ? 'son of' : g === 'Girl' ? 'daughter of' : 'child of');
export const photoFileName = (s) => `${`${s.gr} - ${s.name}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90)}.jpg`;
