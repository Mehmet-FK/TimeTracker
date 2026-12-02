import AR from '../../../assets/i18n/ar.json';
import CS from '../../../assets/i18n/cs.json';
import DE from '../../../assets/i18n/de.json';
import EN from '../../../assets/i18n/en.json';
import ES from '../../../assets/i18n/es.json';
import FA from '../../../assets/i18n/fa.json';
import FI from '../../../assets/i18n/fi.json';
import FR from '../../../assets/i18n/fr.json';
import HR from '../../../assets/i18n/hr.json';
import ID from '../../../assets/i18n/id.json';
import IT from '../../../assets/i18n/it.json';
import JA from '../../../assets/i18n/ja.json';
import KO from '../../../assets/i18n/ko.json';
import NB from '../../../assets/i18n/nb.json';
import NL from '../../../assets/i18n/nl.json';
import PL from '../../../assets/i18n/pl.json';
import PT_BR from '../../../assets/i18n/pt-br.json';
import PT from '../../../assets/i18n/pt.json';
import RO_MD from '../../../assets/i18n/ro-md.json';
import RO from '../../../assets/i18n/ro.json';
import RU from '../../../assets/i18n/ru.json';
import SK from '../../../assets/i18n/sk.json';
import SV from '../../../assets/i18n/sv.json';
import TR from '../../../assets/i18n/tr.json';
import UK from '../../../assets/i18n/uk.json';
import VI from '../../../assets/i18n/vi.json';
import ZH_TW from '../../../assets/i18n/zh-tw.json';
import ZH from '../../../assets/i18n/zh.json';

/**
 * The app is called TimeTracker. No translation may show the old
 * upstream name "Super Productivity" to users. URLs, file paths and
 * identifiers (e.g. app.super-productivity.com, superproductivity://)
 * are not user-visible names and are allowed.
 */
const LOCALES: Record<string, unknown> = {
  ['ar']: AR,
  ['cs']: CS,
  ['de']: DE,
  ['en']: EN,
  ['es']: ES,
  ['fa']: FA,
  ['fi']: FI,
  ['fr']: FR,
  ['hr']: HR,
  ['id']: ID,
  ['it']: IT,
  ['ja']: JA,
  ['ko']: KO,
  ['nb']: NB,
  ['nl']: NL,
  ['pl']: PL,
  ['pt-br']: PT_BR,
  ['pt']: PT,
  ['ro-md']: RO_MD,
  ['ro']: RO,
  ['ru']: RU,
  ['sk']: SK,
  ['sv']: SV,
  ['tr']: TR,
  ['uk']: UK,
  ['vi']: VI,
  ['zh-tw']: ZH_TW,
  ['zh']: ZH,
};

const OLD_NAME = /super ?productivity/i;
// Strips URLs, URI schemes, folder names and snap ids (super-productivity, superproductivity:home).
const IDENTIFIER =
  /[a-z]+:\/\/\S*|\S*super-productivity\S*|\S*\/superproductivity\S*|superproductivity:\S*/g;

const collectStrings = (
  value: unknown,
  path: string,
  out: { path: string; text: string }[],
): void => {
  if (typeof value === 'string') {
    out.push({ path, text: value });
  } else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([k, v]) =>
      collectStrings(v, path ? `${path}.${k}` : k, out),
    );
  }
};

describe('i18n app name', () => {
  it('covers every locale file', () => {
    expect(Object.keys(LOCALES).length).toBe(28);
  });

  Object.entries(LOCALES).forEach(([code, data]) => {
    it(`${code}.json shows TimeTracker, not Super Productivity`, () => {
      const strings: { path: string; text: string }[] = [];
      collectStrings(data, '', strings);
      const offenders = strings
        .filter(({ text }) => OLD_NAME.test(text.replace(IDENTIFIER, '')))
        .map(({ path }) => path);
      expect(offenders).toEqual([]);
    });
  });

  it('uses TimeTracker in the English PWA install text', () => {
    expect((EN as { APP: { B_INSTALL: { MSG: string } } }).APP.B_INSTALL.MSG).toContain(
      'TimeTracker',
    );
  });
});
