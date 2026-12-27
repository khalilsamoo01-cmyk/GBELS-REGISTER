// Settings when the register runs inside one page or the phone app, without a server.
export const ROOT = '/';
export const OWNER_EMAIL = 'khalilsamoo01@gmail.com';
export const OWNER_NAME = 'Khalil Ahmed';
const page = typeof location === 'undefined' ? '' : location.origin;
const test = globalThis.GBELS_TEST || {};
// A page on GitHub knows its own repository from its address, for example https://name.github.io/school/
const hosted = () => { const m = /^([\w-]+)\.github\.io$/i.exec(typeof location === 'undefined' ? '' : location.hostname); if (!m) return ''; const folder = location.pathname.split('/')[1]; return `${m[1]}/${folder && !folder.includes('.') ? folder : `${m[1]}.github.io`}`; };
export const config = {
  onDevice: true, secure: false, setupCode: '', onFreeDisk: false,
  publicUrl: page && page !== 'null' ? page : 'file://', dbUrl: 'device', dbToken: undefined,
  githubApi: test.githubApi || 'https://api.github.com', githubRaw: test.githubRaw || 'https://raw.githubusercontent.com', schoolRepo: hosted() || SCHOOL_REPO,
  mailUrl: test.mailUrl || `https://formsubmit.co/ajax/${OWNER_EMAIL}`,
  // The mail service refuses pages opened as a plain file, so messages can only go from the app or a website.
  mailOff: !test.mailUrl && !/^https?:/.test(page),
};
