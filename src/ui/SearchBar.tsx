import { useId, useMemo, useRef, useState } from 'react';
import { TOPIC_BY_ID } from '../lib/topics';
import { searchWords } from '../lib/words';
import { useDurar } from '../state/store';
import { UI_LANG_APP, useUiLang } from '../lib/uiLang';

const SHOWN = 7;

export function SearchBar() {
  const ar = useUiLang((s) => s.lang === 'ar');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const topic = useDurar((s) => s.topic);
  // Search covers every topic; with a topic chosen, its matches come first.
  const results = useMemo(() => {
    const all = searchWords(query, topic ? 40 : SHOWN);
    if (!topic) return all;
    const inTopic = all.filter((w) => w.topics.includes(topic));
    return [...inTopic, ...all.filter((w) => !w.topics.includes(topic))].slice(0, SHOWN);
  }, [query, topic]);
  const showList = open && query.trim().length > 0;

  const choose = (slug: string) => {
    useDurar.getState().surface(slug);
    setQuery('');
    setOpen(false);
    input.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      const pick = results[active] ?? results[0];
      if (pick) {
        e.preventDefault();
        choose(pick.slug);
      }
    } else if (e.key === 'Escape') {
      if (query) setQuery('');
      else input.current?.blur();
      setOpen(false);
    }
  };

  return (
    // In the app's Arabic it reads right to left: the magnifier on the right, the words from the right
    // (the owner, 11 Dec 2026: "this should go to the right when the user switch it to arabic").
    <div className="search" role="search" data-rtl={UI_LANG_APP && ar ? '' : undefined}>
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search for a word in Arabic, transliteration or English
      </label>
      <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M15.5 15.5 20 20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <input
        ref={input}
        id={`${listId}-input`}
        type="search"
        dir={UI_LANG_APP && ar ? 'rtl' : 'auto'}
        autoComplete="off"
        spellCheck={false}
        // In the app one language, the menus' (src/lib/uiLang.ts): the pair no longer fits beside EN | ع.
        placeholder={UI_LANG_APP ? (ar ? 'ابحث' : 'Search') : 'ابحث · search'}
        value={query}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && results[active] ? `${listId}-${results[active].slug}` : undefined}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
      />
      <kbd className="search-kbd" aria-hidden="true">
        /
      </kbd>
      {showList && (
        <ul id={listId} role="listbox" className="search-list" aria-label="Suggestions">
          {results.length === 0 && <li className="search-empty">No pearl by that name — yet.</li>}
          {results.map((w, i) => (
            <li
              key={w.slug}
              id={`${listId}-${w.slug}`}
              role="option"
              aria-selected={i === active}
              className="search-option"
              data-active={i === active || undefined}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(w.slug);
              }}
            >
              <span className="search-ar" lang="ar" dir="rtl">
                {w.ar}
              </span>
              <span className="search-meta">
                <span className="search-tr">{w.translit}</span>
                <span className="search-en">{w.meanings[0]}</span>
                {w.topics.length > 0 && (
                  <span className="search-chips">
                    {w.topics.map((id) => {
                      const t = TOPIC_BY_ID.get(id);
                      return (
                        t && (
                          <span key={id} className="search-chip" data-here={id === topic || undefined}>
                            {t.name.en}
                          </span>
                        )
                      );
                    })}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
