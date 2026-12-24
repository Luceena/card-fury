import { CLASSIC_RULES, ROOM_RULE_OPTIONS, type RoomRules } from "@card-fury/rules";
import { RULE_LABELS } from "./labels.ts";

const KEYS = Object.keys(ROOM_RULE_OPTIONS) as (keyof RoomRules)[];

const valueText = (key: keyof RoomRules, value: unknown) =>
  (RULE_LABELS[key].value as (value: unknown) => string)(value);

export function RulesEditor({ rules, onChange }: { rules: RoomRules; onChange: (changes: Partial<RoomRules>) => void }) {
  const isClassic = KEYS.every((key) => rules[key] === CLASSIC_RULES[key]);
  return (
    <div className="rules">
      {KEYS.map((key) => (
        <fieldset key={key}>
          <legend>{RULE_LABELS[key].title}</legend>
          <div className="options">
            {ROOM_RULE_OPTIONS[key].map((value) => (
              <label key={String(value)}>
                <input
                  type="radio"
                  name={key}
                  checked={rules[key] === value}
                  onChange={() => onChange({ [key]: value })}
                />
                <span>{valueText(key, value)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <button type="button" className="quiet" disabled={isClassic} onClick={() => onChange(CLASSIC_RULES)}>
        {isClassic ? "Você está no modo clássico" : "Voltar ao modo clássico"}
      </button>
    </div>
  );
}

export function RulesSummary({ rules }: { rules: RoomRules }) {
  return (
    <dl className="rules-summary">
      {KEYS.map((key) => (
        <div key={key}>
          <dt>{RULE_LABELS[key].title}</dt>
          <dd>{valueText(key, rules[key])}</dd>
        </div>
      ))}
    </dl>
  );
}
