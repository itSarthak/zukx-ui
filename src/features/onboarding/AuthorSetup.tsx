"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Link2,
  Loader2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { trackEvent } from "@/shared/analytics/ga";
import { markProductTourPending } from "@/shared/ui/product-tour";
import { ColdStartHint, Spinner } from "@/shared/ui/loading/LoadingPrimitives";
import {
  checkHandleAvailability,
  saveProfile,
  type AuthorProfile,
} from "./profile";
import { SetupFrame } from "./SetupFrame";
import styles from "./setup.module.css";

const HANDLE_PATTERN = /^[a-z][a-z0-9-]{2,29}$/;
const HANDLE_CHECK_DEBOUNCE_MS = 350;

type HandleCheckState =
  | { status: null; handle: string }
  | { status: "available"; handle: string }
  | { status: "unavailable"; handle: string }
  | { status: "invalid"; handle: string; message: string };

function handleFormatError(value: string): string {
  if (!/^[a-z]/.test(value)) {
    return "Start your handle with a letter.";
  }
  return "Use 3–30 letters, numbers, or hyphens, starting with a letter.";
}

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
  onComplete = (path) => window.location.assign(path),
}: {
  profile: AuthorProfile;
  wallOrigin: string;
  onComplete?: (path: string) => void;
}) {
  const [step, setStep] = useState(profile.setupStep);
  const [firstName, setFirstName] = useState(profile.firstName ?? "");
  const [lastName, setLastName] = useState(profile.lastName ?? "");
  const [referralSource, setReferral] = useState(profile.referralSource ?? "");
  const [selected, setSelected] = useState(profile.intendedUseCodes);
  const [handle, setHandle] = useState(profile.handle ?? "");
  const [handleCheck, setHandleCheck] = useState<HandleCheckState | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [finishingError, setFinishingError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const handleField = useRef<HTMLInputElement>(null);
  const autoCompleting = useRef(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const availabilityAbort = useRef<AbortController | null>(null);
  const normalizedHandle = handle.trim().toLowerCase();

  useEffect(() => heading.current?.focus(), [step]);

  useEffect(() => {
    clearTimeout(debounceTimer.current);
    availabilityAbort.current?.abort();

    if (step !== 3 || !normalizedHandle || saving) return;

    const candidate = normalizedHandle;
    debounceTimer.current = setTimeout(() => {
      if (!HANDLE_PATTERN.test(candidate)) {
        setHandleCheck({
          status: "invalid",
          handle: candidate,
          message: handleFormatError(candidate),
        });
        return;
      }

      const controller = new AbortController();
      availabilityAbort.current = controller;
      void checkHandleAvailability(candidate, controller.signal)
        .then((available) => {
          if (controller.signal.aborted) return;
          setHandleCheck({
            status: available ? "available" : "unavailable",
            handle: candidate,
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setHandleCheck({ status: null, handle: candidate });
          }
        });
    }, HANDLE_CHECK_DEBOUNCE_MS);

    return () => {
      clearTimeout(debounceTimer.current);
      availabilityAbort.current?.abort();
    };
  }, [normalizedHandle, saving, step]);

  const finishSetup = useCallback(
    async (claimedHandle?: string | null) => {
      setSaving(true);
      setFinishingError(false);
      try {
        await saveProfile("onboarding/sample-complete", "POST");
        trackEvent("onboarding_completed");
        markProductTourPending(claimedHandle);
        onComplete("/?tour=1");
      } catch {
        setFinishingError(true);
        setSaving(false);
      }
    },
    [onComplete],
  );

  useEffect(() => {
    if (step < 4 || autoCompleting.current) return;
    autoCompleting.current = true;
    void finishSetup(profile.handle ?? normalizedHandle);
  }, [finishSetup, normalizedHandle, profile.handle, step]);

  const handleStatusState =
    step === 3 && normalizedHandle && !saving && !error
      ? handleCheck?.handle === normalizedHandle
        ? handleCheck.status
        : "checking"
      : null;
  const handleStatusText =
    handleStatusState === "checking"
      ? "Checking availability…"
      : handleStatusState === "available"
        ? `@${normalizedHandle} is available.`
        : handleStatusState === "unavailable"
          ? `@${normalizedHandle} is unavailable.`
          : handleStatusState === "invalid" && handleCheck?.status === "invalid"
            ? handleCheck.message
            : "";

  const handleUnavailableForInput = handleStatusState === "unavailable";
  const handleInvalidForInput = handleStatusState === "invalid";

  async function advance(skip = false) {
    setError("");
    if (step === 1 && (!firstName.trim() || !referralSource.trim())) {
      setError("Enter your first name and how you heard about ZUKX.");
      return;
    }
    if (step === 3 && !HANDLE_PATTERN.test(normalizedHandle)) {
      setError(
        "Enter 3–30 letters, numbers, or hyphens, starting with a letter.",
      );
      handleField.current?.focus();
      return;
    }
    if (step === 3 && handleUnavailableForInput) {
      handleField.current?.focus();
      return;
    }
    clearTimeout(debounceTimer.current);
    availabilityAbort.current?.abort();
    setHandleCheck(null);
    setSaving(true);
    try {
      if (step === 1) {
        await saveProfile("onboarding", "PATCH", {
          step,
          firstName,
          lastName,
          referralSource,
        });
        setStep(step + 1);
      } else if (step === 2) {
        const intendedUseCodes = skip ? [] : selected;
        await saveProfile("onboarding", "PATCH", { step, intendedUseCodes });
        setSelected(intendedUseCodes);
        setStep(step + 1);
      } else {
        await saveProfile("handle", "POST", { handle: normalizedHandle });
        autoCompleting.current = true;
        setStep(4);
        await finishSetup(normalizedHandle);
      }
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

  if (step >= 4) {
    return (
      <SetupFrame>
        <main className={styles.shell}>
          <div className={styles.intros}>
            <h1 id="setup-heading" ref={heading} tabIndex={-1}>
              {finishingError
                ? "Finish setting up your workspace"
                : "Preparing your workspace…"}
            </h1>
            <p>
              {finishingError
                ? "Your handle is saved. Retry to open your dashboard and start the guided tour."
                : "Taking you to your dashboard for a quick guided tour."}
            </p>
            {!finishingError && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  marginTop: 12,
                }}
              >
                <ColdStartHint active={!finishingError} />
              </div>
            )}
          </div>
          {finishingError && (
            <div className={styles.card}>
              <p className={styles.error} role="alert">
                We couldn’t finish workspace setup. Try again.
              </p>
              <footer className={styles.actions}>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={saving}
                  onClick={() =>
                    void finishSetup(profile.handle ?? normalizedHandle)
                  }
                >
                  Try again
                </button>
              </footer>
            </div>
          )}
        </main>
      </SetupFrame>
    );
  }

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
                <div
                  className={styles.handleWrap}
                  data-state={handleStatusState ?? undefined}
                >
                  <div
                    className={styles.handle}
                    data-invalid={
                      Boolean(
                        error ||
                          handleUnavailableForInput ||
                          handleInvalidForInput,
                      ) || undefined
                    }
                  >
                    <span className={styles.handlePrefix} aria-hidden="true">
                      @
                    </span>
                    <input
                      id="setup-handle"
                      ref={handleField}
                      value={handle}
                      maxLength={30}
                      placeholder="mira-writes"
                      autoCapitalize="none"
                      autoComplete="off"
                      spellCheck={false}
                      aria-describedby={
                        handleStatusState
                          ? "handle-hint handle-status-tip handle-note"
                          : "handle-hint handle-note"
                      }
                      aria-invalid={
                        Boolean(
                          error ||
                            handleUnavailableForInput ||
                            handleInvalidForInput,
                        ) || undefined
                      }
                      onChange={(event) => {
                        const field = event.currentTarget;
                        const lowercase = field.value.replace(
                          /[A-Z]/g,
                          (letter) => letter.toLowerCase(),
                        );
                        if (field.value !== lowercase) {
                          const {
                            selectionStart,
                            selectionEnd,
                            selectionDirection,
                          } = field;
                          field.value = lowercase;
                          field.setSelectionRange(
                            selectionStart,
                            selectionEnd,
                            selectionDirection ?? undefined,
                          );
                        }
                        if (lowercase.trim() !== normalizedHandle) {
                          setHandleCheck(null);
                        }
                        setHandle(lowercase);
                        setError("");
                      }}
                    />
                    {handleStatusState && (
                      <span
                        className={styles.handleStatus}
                        data-state={handleStatusState}
                      >
                        <button
                          type="button"
                          className={styles.handleStatusBtn}
                          aria-label={handleStatusText}
                          title={handleStatusText}
                        >
                          {handleStatusState === "checking" && (
                            <Loader2
                              size={16}
                              className={styles.spinner}
                              aria-hidden="true"
                            />
                          )}
                          {handleStatusState === "available" && (
                            <CheckCircle2 size={16} aria-hidden="true" />
                          )}
                          {(handleStatusState === "unavailable" ||
                            handleStatusState === "invalid") && (
                            <AlertCircle size={16} aria-hidden="true" />
                          )}
                        </button>
                      </span>
                    )}
                  </div>
                  {handleStatusState && (
                    <span
                      id="handle-status-tip"
                      className={styles.handleStatusTip}
                      role={
                        handleStatusState === "unavailable" ||
                        handleStatusState === "invalid"
                          ? "alert"
                          : "status"
                      }
                    >
                      {handleStatusText}
                    </span>
                  )}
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
                <div className={styles.permanentCallout} id="handle-note">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <strong>Your handle is permanent once you claim it.</strong>
                </div>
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
                  setHandleCheck(null);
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
            <button
              type="submit"
              className={styles.primary}
              disabled={saving || (step === 3 && handleUnavailableForInput)}
              aria-busy={saving || undefined}
            >
              {saving ? (
                <>
                  <Spinner size={14} /> {step === 3 ? "Claiming…" : "Saving…"}
                </>
              ) : step === 3 ? (
                "Claim handle"
              ) : (
                "Next"
              )}
            </button>
          </footer>
        </form>
      </main>
    </SetupFrame>
  );
}
