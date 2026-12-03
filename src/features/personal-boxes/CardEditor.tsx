import type { PersonalManifest } from '../../../packages/magic-box-sdk/schema';
import { useLocale } from '../../contexts/LocaleContext';

type Card = PersonalManifest['cards'][string];
export default function CardEditor({
  manifest,
  onChange,
}: {
  manifest: PersonalManifest;
  onChange: (m: PersonalManifest) => void;
}) {
  const { locale } = useLocale(),
    tw = locale === 'tw';
  function update(id: string, card: Card) {
    onChange({ ...manifest, cards: { ...manifest.cards, [id]: card } });
  }
  return (
    <fieldset>
      <legend>{tw ? '結果卡設計' : 'Result card design'}</legend>
      {Object.entries(manifest.cards).map(([id, c]) => (
        <fieldset key={id}>
          <legend>{id}</legend>
          <label>
            {tw ? '卡片標題' : 'Title'}{' '}
            <input
              value={c.title}
              onChange={(e) =>
                update(id, { ...c, title: e.target.value || id })
              }
            />
          </label>
          <label>
            {tw ? '呈現方式' : 'Presentation'}{' '}
            <select
              value={
                c.view === 'template' ? `template:${c.templateId}` : c.view
              }
              onChange={(e) => {
                const v = e.target.value;
                const meta = {
                  title: c.title,
                  tag: c.tag,
                  kind: c.kind,
                  expand: c.expand,
                };
                update(
                  id,
                  v === 'text' || v === 'code'
                    ? { ...meta, view: v }
                    : { ...meta, view: 'template', templateId: v.slice(9) },
                );
              }}
            >
              <option value="text">{tw ? '純文字' : 'Text'}</option>
              <option value="code">{tw ? '程式碼' : 'Code'}</option>
              {Object.keys(manifest.templates).map((name) => (
                <option key={name} value={`template:${name}`}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={c.expand !== false}
              onChange={(e) => update(id, { ...c, expand: e.target.checked })}
            />
            {tw ? '允許展開' : 'Allow expansion'}
          </label>
        </fieldset>
      ))}
    </fieldset>
  );
}
