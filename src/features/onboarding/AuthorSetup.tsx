"use client";

import { Link2, Lock } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FirstPostDemo } from "./FirstPostDemo";
import { saveProfile, type AuthorProfile } from "./profile";
import { SetupFrame } from "./SetupFrame";
import styles from "./setup.module.css";

const steps = [
  [
    "Tell us more about yourself",
    "We’ll use this information to set up your ZUKX account.",
  ],
  [
    "How do you plan to use ZUKX?",
    "Select all the ways you plan to write and publish on ZUKX.",
  ],
  [
    "Choose your handle",
    "Your handle is part of the link readers use to find your ZUKX wall and published posts.",
  ],
];

const uses = [
  [
    "Marketing",
    "Publish announcements, articles, or newsletters to reach your audience.",
  ],
  ["Sales", "Share case studies and product explainers with prospects."],
  ["Product", "Write release notes, changelogs, and updates for your users."],
  [
    "Customer Success",
    "Publish how-to guides and resources customers can refer back to.",
  ],
  ["Other", ""],
];

export function AuthorSetup({
  profile,
  wallOrigin,
}: {
  profile: AuthorProfile;
  wallOrigin: string;
}) {
  const [step, setStep] = useState(profile.setupStep);
  const [firstName, setFirstName] = useState(profile.firstName ?? "");
  const [lastName, setLastName] = useState(profile.lastName ?? "");
  const [referralSource, setReferral] = useState(profile.referralSource ?? "");
  const [selected, setSelected] = useState(profile.intendedUseCodes);
  const [handle, setHandle] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const handleField = useRef<HTMLInputElement>(null);
  const normalizedHandle = handle.trim().toLowerCase();

  useEffect(() => heading.current?.focus(), [step]);

  async function advance(skip = false) {
    setError("");
    if (step === 1 && (!firstName.trim() || !referralSource.trim())) {
      setError("Enter your first name and how you heard about ZUKX.");
      return;
    }
    if (step === 3 && !/^[a-z][a-z0-9-]{2,29}$/.test(normalizedHandle)) {
      setError(
        "Enter 3–30 letters, numbers, or hyphens, starting with a letter.",
      );
      handleField.current?.focus();
      return;
    }
    setSaving(true);
    try {
      if (step === 1) {
        await saveProfile("onboarding", "PATCH", {
          step,
          firstName,
          lastName,
          referralSource,
        });
      } else if (step === 2) {
        const intendedUseCodes = skip ? [] : selected;
        await saveProfile("onboarding", "PATCH", { step, intendedUseCodes });
        setSelected(intendedUseCodes);
      } else {
        await saveProfile("handle", "POST", { handle: normalizedHandle });
      }
      setStep(step + 1);
    } catch (status) {
      setError(
        status === 409 && step === 3
          ? "That handle is unavailable. Choose another or reload to see your saved setup."
          : "We couldn’t save this step. Try again.",
      );
      if (step === 3) handleField.current?.focus();
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void advance();
  }

  if (step >= 4)
    return (
      <FirstPostDemo onComplete={(path) => window.location.assign(path)} />
    );

  return (
    <SetupFrame>
      <main className={styles.shell}>
        <div className={styles.progress}>
          <p>Step {step} of 3</p>
          <ol aria-label="Setup progress">
            {steps.map(([title], index) => (
              <li
                key={title}
                aria-current={index + 1 === step ? "step" : undefined}
                data-complete={index < step}
              >
                <span className="sr-only">{title}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.intros}>
          {steps.map(([title, description], index) => (
            <div
              key={title}
              inert={index + 1 !== step}
              aria-hidden={index + 1 !== step}
            >
              <h1
                id={index + 1 === step ? "setup-heading" : undefined}
                ref={index + 1 === step ? heading : undefined}
                tabIndex={-1}
              >
                {title}
              </h1>
              <p>{description}</p>
            </div>
          ))}
        </div>
        <form
          className={styles.card}
          aria-labelledby="setup-heading"
          onSubmit={submit}
        >
          <fieldset disabled={saving} className={styles.fields}>
            {step === 1 && (
              <>
                <label>
                  Email
                  <input type="email" value={profile.email} readOnly />
                </label>
                <div className={styles.names}>
                  <label>
                    First name
                    <input
                      autoComplete="given-name"
                      required
                      maxLength={80}
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                    />
                  </label>
                  <label>
                    Last name
                    <input
                      autoComplete="family-name"
                      maxLength={80}
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                    />
                  </label>
                </div>
                <label>
                  How did you hear about ZUKX?
                  <input
                    required
                    maxLength={160}
                    placeholder="e.g. A friend, social media, or search"
                    value={referralSource}
                    onChange={(event) => setReferral(event.target.value)}
                  />
                </label>
              </>
            )}
            {step === 2 &&
              uses.map(([name, description], index) => {
                const code = index + 1;
                return (
                  <label className={styles.option} key={name}>
                    <span>
                      <strong>{name}</strong>
                      {description && <small>{description}</small>}
                    </span>
                    <input
                      type="checkbox"
                      checked={selected.includes(code)}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? [...selected, code]
                            : selected.filter((value) => value !== code),
                        )
                      }
                    />
                  </label>
                );
              })}
            {step === 3 && (
              <>
                <label htmlFor="setup-handle">Handle</label>
                <div className={styles.handle}>
                  <span aria-hidden="true">@</span>
                  <input
                    id="setup-handle"
                    ref={handleField}
                    value={handle}
                    maxLength={30}
                    placeholder="mira-writes"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    aria-describedby="handle-hint handle-note"
                    aria-invalid={!!error}
                    onChange={(event) => {
                      setHandle(event.target.value);
                      setError("");
                    }}
                  />
                </div>
                <p className={styles.hint} id="handle-hint">
                  Use 3–30 letters, numbers, or hyphens. Start with a letter.
                </p>
                <div className={styles.wall}>
                  <Link2 size={20} aria-hidden="true" />
                  <div>
                    Your wall link
                    <br />
                    <span>
                      {wallOrigin}
                      <strong>/@{normalizedHandle || "your-handle"}</strong>
                    </span>
                  </div>
                </div>
                <p className={styles.hint} id="handle-note">
                  <Lock size={14} aria-hidden="true" />
                  Your handle is permanent once you claim it.
                </p>
              </>
            )}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </fieldset>
          <footer className={styles.actions}>
            {step > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setError("");
                  setStep(step - 1);
                }}
              >
                Back
              </button>
            )}
            {step === 2 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => advance(true)}
              >
                Skip
              </button>
            )}
            <button type="submit" className={styles.primary} disabled={saving}>
              {step === 3 ? "Claim handle" : "Next"}
            </button>
          </footer>
        </form>
      </main>
    </SetupFrame>
  );
}
