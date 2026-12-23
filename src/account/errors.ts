import { AccountError, type AccountErrorCode } from './types';
import { tNow } from '../lib/uiLang';

const MESSAGES: Record<AccountErrorCode, string> = {
  invalid_credentials: 'That email and password don’t match. Check them and try again.',
  email_not_confirmed: 'Please confirm your email first. The link is in the message we sent you.',
  email_taken: 'That email already has an account. Sign in instead, or reset your password.',
  weak_password: 'Choose a longer password: at least 8 characters, ideally a short phrase.',
  same_password: 'That’s your current password. Choose a new one.',
  email_unavailable: 'Durar can’t send emails just yet, so this step isn’t available right now.',
  invalid_email: 'That email address doesn’t look right.',
  rate_limited: 'Too many attempts just now. Wait a minute, then try again.',
  email_rate_limited: 'We can’t send another email just yet. Check your inbox and your spam folder: one may already be there. If not, wait a few minutes and try again.',
  captcha_failed: 'We couldn’t finish the quick check that keeps bots out. Check your connection, reload the page and try again.',
  network: 'We couldn’t reach the server. Check your connection and try again.',
  limit_reached: 'You’ve reached the limit of saved pearls.',
  name_length: 'Names are 3 to 20 characters long.',
  name_characters: 'Use letters (Latin or Arabic), numbers, spaces, dots, dashes or underscores. No emoji or symbols.',
  name_mixed: 'Use either Latin or Arabic letters in a name, not both.',
  name_reserved: 'That name is reserved. Choose another one, or let us pick one for you.',
  name_not_allowed: 'That name isn’t allowed on The Deep. Choose another one.',
  name_taken: 'Another diver already has that name. Choose another one.',
  rename_too_soon: 'You can change your name once a day. Try again tomorrow.',
  not_configured: 'Accounts aren’t available on this site yet.',
  unknown: 'Something went wrong on our side. Please try again in a moment.',
};

/** The same in Arabic, for the iPhone app's Arabic menus (src/lib/uiLang.ts). */
const MESSAGES_AR: Record<AccountErrorCode, string> = {
  invalid_credentials: 'البريد وكلمة المرور غير متطابقين. تحقّق منهما وحاول مجددًا.',
  email_not_confirmed: 'أكّد بريدك أولًا. الرابط في الرسالة التي أرسلناها إليك.',
  email_taken: 'لهذا البريد حساب من قبل. سجّل الدخول، أو أعد تعيين كلمة المرور.',
  weak_password: 'اختر كلمة مرور أطول: 8 أحرف على الأقل، والأفضل عبارة قصيرة.',
  same_password: 'هذه كلمة مرورك الحالية. اختر كلمة جديدة.',
  email_unavailable: 'لا تستطيع دُرَر إرسال الرسائل بعد، لذلك هذه الخطوة غير متاحة الآن.',
  invalid_email: 'يبدو أن عنوان البريد غير صحيح.',
  rate_limited: 'محاولات كثيرة في وقت قصير. انتظر دقيقة ثم حاول مجددًا.',
  email_rate_limited: 'لا يمكننا إرسال رسالة أخرى الآن. افحص بريدك الوارد ومجلد الرسائل غير المرغوب فيها، فقد تكون وصلتك رسالة. وإن لم تجدها، فانتظر بضع دقائق وحاول مجددًا.',
  captcha_failed: 'لم نتمكّن من إكمال الفحص السريع الذي يمنع الروبوتات. تحقّق من اتصالك وحاول مجددًا.',
  network: 'تعذّر الوصول إلى الخادم. تحقّق من اتصالك وحاول مجددًا.',
  limit_reached: 'وصلت إلى الحد الأقصى من اللآلئ المحفوظة.',
  name_length: 'يتكوّن الاسم من 3 إلى 20 حرفًا.',
  name_characters: 'استعمل حروفًا (لاتينية أو عربية) وأرقامًا ومسافات ونقاطًا وشرطات. بلا رموز تعبيرية أو رموز أخرى.',
  name_mixed: 'استعمل في الاسم حروفًا لاتينية أو عربية، لا الاثنين معًا.',
  name_reserved: 'هذا الاسم محجوز. اختر اسمًا آخر، أو دعنا نختار لك.',
  name_not_allowed: 'هذا الاسم غير مسموح به في العمق. اختر اسمًا آخر.',
  name_taken: 'لدى غوّاص آخر هذا الاسم. اختر اسمًا آخر.',
  rename_too_soon: 'يمكنك تغيير اسمك مرة واحدة في اليوم. حاول غدًا.',
  not_configured: 'الحسابات غير متاحة على هذا الموقع بعد.',
  unknown: 'حدث خطأ من جهتنا. حاول مجددًا بعد قليل.',
};

export function friendlyMessage(error: unknown): string {
  const code = toAccountError(error).code;
  return tNow(MESSAGES[code], MESSAGES_AR[code]);
}

export function toAccountError(error: unknown): AccountError {
  if (error instanceof AccountError) return error;
  if (error instanceof TypeError || (error instanceof Error && /fetch|network/i.test(error.message))) {
    return new AccountError('network', error instanceof Error ? error.message : undefined);
  }
  return new AccountError('unknown', error instanceof Error ? error.message : String(error));
}
