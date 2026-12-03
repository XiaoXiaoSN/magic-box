import { useLocale } from '../../contexts/LocaleContext';
import { parseInput } from '../../functions/parseOptions';
import RunPanel from './RunPanel';
import { useInstalled } from './useInstalled';

export default function HomeRun({
  input,
  onPaste,
}: {
  input: string;
  onPaste: (text: string) => void;
}) {
  const { items, ready } = useInstalled();
  const { locale } = useLocale();
  const [, opts] = parseInput(input);
  const matches = items.filter(
    (p) =>
      p.enabled &&
      p.manifest.operations.some((o) =>
        [o.directive, ...(o.aliases ?? [])].some((k) =>
          Object.hasOwn(opts ?? {}, k),
        ),
      ),
  );
  return (
    <div className="personal-result">
      {matches.map((p) => (
        <section key={`${p.manifest.id}:${p.revision ?? ''}`}>
          <h3>{p.manifest.name}</h3>
          <RunPanel
            key={input}
            pkg={p}
            raw={input}
            values={p.params}
            preview={false}
            onPaste={(v) => onPaste(`::secret\n${v}`)}
          />
        </section>
      ))}
      {ready && !matches.length && (
        <p>
          {locale === 'tw'
            ? '找不到已啟用的個人指令'
            : 'No enabled personal box matches this directive.'}
        </p>
      )}
    </div>
  );
}
