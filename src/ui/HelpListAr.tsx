import { accountsMode } from '../account/backend';

/** The "?" box's list in the app's Arabic (src/ui/HelpBox.tsx). Only the app shows it, so it loads apart. */
export default function HelpListAr() {
  return (
    <ul className="help-list">
      {/* First (the owner, 23 Dec 2026: "make the users aware that they can press the letter... it's not in ?"). */}
      <li>
        <span className="help-key">اضغط على الكلمة العربية الكبيرة</span> لترى حروفها، وأشكال كل حرف، ومقاطعها.
      </li>
      <li>
        <span className="help-key">اسحب يمينًا</span> للكلمة التالية، كأنك تقلّب صفحة في كتاب عربي.
      </li>
      <li>
        <span className="help-key">اسحب يسارًا</span> للعودة إلى الكلمة السابقة، وزرّ «السابق» يفعل الشيء
        نفسه.
      </li>
      <li>
        <span className="help-key">اسحب للأعلى</span> إذا كنت تعرف الكلمة، فتغوص اللؤلؤة في الأعماق وتعود لاحقًا. غيّرت
        رأيك؟ اضغط «تراجع».
      </li>
      <li>الكلمات التي لا تحدّدها تعود من تلقاء نفسها في موعدها.</li>
      <li>
        <span className="help-key">كلمات لتتعلّمها</span>: يعرض الكتاب تحت البطاقة كلمةً لتتعلّمها من كل جملة، مع معناها.
      </li>
      <li>
        <span className="help-key">اضغط على أي كلمة في الجملة</span> لتسمعها وترى معناها.
      </li>
      <li>
        <span className="help-key">اضغط مطوّلًا على مكبّر الصوت</span> لتسمع الكلمة أو الجملة ببطء.
      </li>
      <li>
        <span className="help-key">اضغط على لؤلؤة</span> في الخلفية لتقريبها.
      </li>
      <li>
        <span className="help-key">ابحث</span> بالعربية أو الإنجليزية في الأعلى.
      </li>
      {accountsMode !== 'off' && (
        <li>
          <span className="help-key">احفظ</span> كلمةً باللؤلؤة الصغيرة على بطاقتها، وسجّل الدخول لتبقى لآلئك على كل
          أجهزتك.
        </li>
      )}
    </ul>
  );
}
