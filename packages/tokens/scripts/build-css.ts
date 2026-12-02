import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adminCss, themeCss } from '../src/css';

const out = join(__dirname, '..', 'theme.css');
writeFileSync(out, themeCss());
console.log(`Wrote ${out}`);

const admin = join(__dirname, '..', 'admin.css');
writeFileSync(admin, adminCss());
console.log(`Wrote ${admin}`);
