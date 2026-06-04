import { memo, useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

const RHF_VERSION = '7.77.0';
const OPTIONS = ['a', 'b', 'c'];

/**
 * A memoized field that receives a STABLE `control` prop (control is stable
 * across renders). It therefore never re-renders when <App/> re-renders.
 *
 * This is the crux of the repro: it mirrors how real apps shield field
 * subtrees from re-rendering — the React Compiler's automatic memoization,
 * react-aria's RadioGroup (which memoizes its children), React.memo, etc.
 * useController only (re-)registers its field as a render-phase side effect,
 * so a field that never re-renders is never re-registered after a reset()
 * clears it.
 *
 * (The naive repro — a Controller that reads useFormContext() under a changing
 * `<FormProvider {...form}>` value — does NOT reproduce, because the context
 * change forces a re-render that re-registers the field. That is why minimal
 * snacks looked fine.)
 */
const RadioFieldMemo = memo(function RadioFieldMemo({ control }) {
  return (
    <Controller
      control={control}
      name="choice"
      render={({ field }) => (
        <fieldset style={{ margin: '16px 0' }}>
          <legend>
            <code>choice</code> — memoized Controller, stable props
          </legend>
          {OPTIONS.map((v) => (
            <label key={v} style={{ marginRight: 16 }}>
              <input
                type="radio"
                checked={field.value === v}
                onChange={() => field.onChange(v)}
              />{' '}
              {v}
            </label>
          ))}
        </fieldset>
      )}
    />
  );
});

function LiveValue({ control }) {
  const choice = useWatch({ control, name: 'choice' });
  return (
    <p>
      Live <code>choice</code> value:{' '}
      <strong style={{ fontSize: 20 }}>{String(choice)}</strong>
    </p>
  );
}

// Polls the internal field registry so the broken state is visible without
// relying on a re-render (which is exactly what is missing).
function RegistrationProbe({ control }) {
  const [registered, setRegistered] = useState(() => !!control._fields.choice);
  useEffect(() => {
    const id = setInterval(() => {
      setRegistered(!!control._fields.choice);
    }, 300);
    return () => clearInterval(id);
  }, [control]);
  return (
    <p style={{ fontFamily: 'monospace' }}>
      <code>control._fields.choice</code> registered:{' '}
      <strong style={{ color: registered ? 'green' : 'crimson' }}>
        {String(registered)}
      </strong>
    </p>
  );
}

export default function App() {
  const form = useForm({ defaultValues: { choice: 'a' } });

  // Reading isDirty subscribes <App/> to the root formState, so <App/> DOES
  // re-render after reset() — but the memoized field (stable props) is skipped.
  const { isDirty } = form.formState;

  useEffect(() => {
    // The trigger: a reset() on mount (extremely common — syncing async
    // defaults, etc.). reset() clears control._fields. Because the memoized
    // field never re-renders, useController never re-registers "choice".
    form.reset({ choice: 'a' });
  }, [form]);

  return (
    <main
      style={{
        font: '15px/1.6 system-ui, sans-serif',
        maxWidth: 680,
        margin: '40px auto',
        padding: '0 16px',
      }}
    >
      <h1>react-hook-form #13455 — minimal repro</h1>
      <p>
        <code>react-hook-form@{RHF_VERSION}</code>
      </p>
      <p>
        Click radio <code>b</code> or <code>c</code>. Nothing happens — the
        value stays <code>a</code> and the radio never moves, because the field
        was dropped from <code>control._fields</code> by the on-mount{' '}
        <code>reset()</code> and was never re-registered.
      </p>

      <RadioFieldMemo control={form.control} />
      <LiveValue control={form.control} />
      <RegistrationProbe control={form.control} />

      <button type="button" disabled={!isDirty}>
        Save (enabled once dirty)
      </button>

      <hr style={{ margin: '24px 0' }} />
      <details>
        <summary>Why this happens</summary>
        <ol>
          <li>
            On mount, the Controller registers <code>choice</code> into{' '}
            <code>control._fields</code> (render-phase side effect).
          </li>
          <li>
            The <code>reset()</code> effect runs and clears{' '}
            <code>control._fields</code> and <code>_names.mount</code>.
          </li>
          <li>
            <code>v7.75.0+</code> gated <code>shouldRenderFormState</code>'s
            main branch behind <code>isRoot</code> (PR #13398), so the reset no
            longer re-renders <em>named</em> <code>useFormState</code>{' '}
            subscribers — i.e. Controllers. It still re-renders the root
            subscriber, which is why <code>App</code> itself re-renders.
          </li>
          <li>
            The memoized field has stable props, so it is skipped on{' '}
            <code>App</code>'s re-render. Its Controller never re-renders, so the
            render-phase <code>register()</code> never runs again →{' '}
            <code>choice</code> stays missing from <code>_fields</code>.
          </li>
          <li>
            RHF's internal <code>onChange</code> early-returns when{' '}
            <code>get(_fields, name)</code> is undefined → the click is a no-op.
          </li>
        </ol>
      </details>
    </main>
  );
}
