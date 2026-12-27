import theme from '../public/css/theme.css';
import app from '../public/css/app.css';
import print from '../public/css/print.css';
for (const css of [theme, app, print]) { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }
