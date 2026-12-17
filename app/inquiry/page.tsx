"use client";

import { Fragment, useCallback, useState, type FormEvent } from "react";
import SubpageHeader from "@/components/SubpageHeader";
import MenuViewer from "@/components/MenuViewer";
import {
  MIN_HOURS,
  estimate,
  isOptionAvailable,
  options,
  toMinutes,
  spaceLabels,
  won,
  type EstimateInput,
  type Option,
  type Space,
} from "@/lib/pricing";

// Typed fields stay at 16px on phones: iOS zooms the page in on anything smaller.
const fieldClass =
  "border-b border-foreground/30 bg-transparent py-2 text-base sm:text-[15px] text-foreground placeholder:text-foreground/40 outline-none focus:border-foreground";
const labelClass =
  "text-[17px] sm:text-lg font-bold leading-snug text-foreground";
const labelHintClass =
  "text-[13px] sm:text-sm font-normal text-foreground/75";
const optionClass =
  "flex items-center gap-2 text-sm sm:text-[15px] text-foreground cursor-pointer";
const errorFieldClass = "border-red-600 focus:border-red-600";

const REQUIRED_FIELDS = [
  "name",
  "contact",
  "date",
  "guests",
  "startTime",
  "endTime",
  "drinkOrder",
];

// Start and end times every 30 minutes, 06:00–24:00.
const TIMES = Array.from({ length: 37 }, (_, i) => {
  const minutes = 6 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${minutes % 60 ? "30" : "00"}`;
});

const SPACES = Object.keys(spaceLabels) as Space[];

function readEstimateInput(form: HTMLFormElement): EstimateInput {
  const data = new FormData(form);
  return {
    spaces: data.getAll("spaces") as Space[],
    options: data.getAll("options") as Option[],
    guests: Number(data.get("guests")) || 0,
    startTime: String(data.get("startTime") ?? ""),
    endTime: String(data.get("endTime") ?? ""),
  };
}

function EstimateBox({ input }: { input: EstimateInput }) {
  const result = estimate(input);
  return (
    <section
      aria-label="예상 견적"
      aria-live="polite"
      className="mt-2 border-y border-foreground py-5"
    >
      <h2 className={`${labelClass} mb-4`}>예상 견적</h2>
      {result ? (
        <>
          <ul className="flex flex-col gap-3 break-keep text-[13px] sm:text-sm text-foreground">
            {result.lines.map((line) => (
              <li
                key={line.label}
                className="flex items-baseline justify-between gap-4"
              >
                <span className="flex flex-col">
                  <span>{line.label}</span>
                  {line.detail && (
                    <span className="text-[12px] text-foreground/75 tabular-nums">
                      {line.detail}
                    </span>
                  )}
                </span>
                <span className="shrink-0 tabular-nums">
                  {won(line.amount)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-foreground/15 pt-4">
            <span className="text-sm font-bold text-foreground">예상 금액</span>
            <span className="text-lg sm:text-xl font-bold tabular-nums text-foreground">
              {won(result.total)}
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-foreground/75">
            {result.hours < MIN_HOURS && (
              <>
                최소 이용 시간 {MIN_HOURS}시간 기준으로 계산했습니다.
                <br />
              </>
            )}
            VAT 별도 금액이며, 실제 금액은 상담 후 확정됩니다.
          </p>
        </>
      ) : (
        <p className="text-[13px] sm:text-sm text-foreground/75">
          {input.startTime && input.endTime
            ? "종료 시간을 시작 시간 이후로 선택해 주세요."
            : "이용 시간을 선택하면 예상 견적이 계산됩니다."}
        </p>
      )}
    </section>
  );
}

function FieldError({
  show,
  message = "필수 사항입니다.",
}: {
  show: boolean;
  message?: string;
}) {
  if (!show) return null;
  return <p className="text-xs text-red-600">{message}</p>;
}

export default function InquiryPage() {
  const [submitted, setSubmitted] = useState(false);
  const [drinkOrder, setDrinkOrder] = useState<"yes" | "no" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [errors, setErrors] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [estimateInput, setEstimateInput] = useState<EstimateInput>({
    spaces: [],
    options: [],
    guests: 0,
    startTime: "",
    endTime: "",
  });

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const required =
      data.get("drinkOrder") === "yes"
        ? [...REQUIRED_FIELDS, "drinkTime"]
        : REQUIRED_FIELDS;
    const missing = required.filter(
      (field) => !String(data.get(field) ?? "").trim(),
    );
    const start = toMinutes(String(data.get("startTime") ?? ""));
    const end = toMinutes(String(data.get("endTime") ?? ""));
    if (start !== null && end !== null && end <= start) {
      missing.push("timeOrder");
    }
    if (missing.length > 0) {
      setErrors(new Set(missing));
      const first = e.currentTarget.elements.namedItem(
        missing[0] === "timeOrder" ? "endTime" : missing[0],
      );
      const el = first instanceof RadioNodeList ? first[0] : first;
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
      return;
    }

    setSending(true);
    setSendFailed(false);
    try {
      const res = await fetch("/api/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(data),
          spaces: data.getAll("spaces"),
          options: data.getAll("options"),
        }),
      });
      if (!res.ok) throw new Error();
      setSubmitted(true);
    } catch {
      setSendFailed(true);
    } finally {
      setSending(false);
    }
  }

  function handleChange(e: FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    // Untick options the chosen spaces rule out, so they are not submitted.
    const spaces = new FormData(form).getAll("spaces") as Space[];
    form
      .querySelectorAll<HTMLInputElement>('input[name="options"]')
      .forEach((input) => {
        if (!isOptionAvailable(input.value as Option, spaces)) {
          input.checked = false;
        }
      });
    setEstimateInput(readEstimateInput(form));
    clearError(e);
  }

  function clearError(e: FormEvent<HTMLFormElement>) {
    const name = (e.target as HTMLInputElement).name;
    // Changing either time may fix the start/end order.
    const names =
      name === "startTime" || name === "endTime" ? [name, "timeOrder"] : [name];
    if (!names.some((n) => errors.has(n))) return;
    const next = new Set(errors);
    names.forEach((n) => next.delete(n));
    setErrors(next);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SubpageHeader />

      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-10 md:py-14">
        <h1 className="mb-10 text-2xl sm:text-3xl font-bold uppercase tracking-[0.2em] text-foreground">
          Inquiry
        </h1>
        {submitted ? (
          <p className="text-base text-foreground">
            문의가 접수되었습니다. 빠른 시일 내에 연락드리겠습니다.
          </p>
        ) : (
          <form
            onSubmit={handleSubmit}
            onChange={handleChange}
            noValidate
            className="flex flex-col gap-10"
          >
            <div className="flex flex-col gap-2">
              <label className={labelClass} htmlFor="name">
                이름
              </label>
              <input
                id="name"
                name="name"
                type="text"
                className={`${fieldClass} ${errors.has("name") ? errorFieldClass : ""}`}
              />
              <FieldError show={errors.has("name")} />
            </div>

            <div className="flex flex-col gap-2">
              <label className={labelClass} htmlFor="contact">
                연락처{" "}
                <span className={labelHintClass}>
                  (전화번호 / 이메일 / 인스타그램)
                </span>
              </label>
              <input
                id="contact"
                name="contact"
                type="text"
                className={`${fieldClass} ${errors.has("contact") ? errorFieldClass : ""}`}
              />
              <FieldError show={errors.has("contact")} />
            </div>

            <div className="flex flex-col gap-2">
              <label className={labelClass} htmlFor="date">
                희망 날짜
              </label>
              <input
                id="date"
                name="date"
                type="date"
                className={`${fieldClass} ${errors.has("date") ? errorFieldClass : ""}`}
              />
              <FieldError show={errors.has("date")} />
            </div>

            <div className="flex flex-col gap-2">
              <label className={labelClass} htmlFor="guests">
                인원
              </label>
              <input
                id="guests"
                name="guests"
                type="number"
                min={1}
                className={`${fieldClass} ${errors.has("guests") ? errorFieldClass : ""}`}
              />
              <FieldError show={errors.has("guests")} />
            </div>

            <fieldset className="flex flex-col gap-3">
              <legend className={`${labelClass} mb-3`}>이용 공간</legend>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <label className={`${optionClass} cursor-default`}>
                  <input
                    type="checkbox"
                    checked
                    disabled
                    className="accent-foreground"
                  />
                  스튜디오
                  <span className="text-xs text-foreground/75">
                    (기본 포함)
                  </span>
                </label>
                {SPACES.map((space) => (
                  <label key={space} className={optionClass}>
                    <input
                      type="checkbox"
                      name="spaces"
                      value={space}
                      className="accent-foreground"
                    />
                    {spaceLabels[space]}
                  </label>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-foreground/75">
                중정과 카페를 모두 선택하면 전체 대관으로 계산됩니다.
              </p>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className={`${labelClass} mb-3`}>이용 시간</legend>
              <div className="flex items-center gap-3">
                {(["startTime", "endTime"] as const).map((name, i) => (
                  <Fragment key={name}>
                    {i > 0 && <span className="text-foreground/75">–</span>}
                    <select
                      name={name}
                      aria-label={i === 0 ? "시작 시간" : "종료 시간"}
                      defaultValue=""
                      className={`${fieldClass} flex-1 ${
                        errors.has(name) ||
                        (name === "endTime" && errors.has("timeOrder"))
                          ? errorFieldClass
                          : ""
                      }`}
                    >
                      <option value="" disabled>
                        {i === 0 ? "시작" : "종료"}
                      </option>
                      {TIMES.map((time) => (
                        <option key={time} value={time}>
                          {time}
                        </option>
                      ))}
                    </select>
                  </Fragment>
                ))}
              </div>
              <FieldError
                show={errors.has("startTime") || errors.has("endTime")}
              />
              <FieldError
                show={
                  errors.has("timeOrder") &&
                  !errors.has("startTime") &&
                  !errors.has("endTime")
                }
                message="종료 시간을 시작 시간 이후로 선택해 주세요."
              />
              <p className="text-xs leading-relaxed text-foreground/75">
                준비와 정리 시간을 포함해 주세요. 최소 이용 시간은 {MIN_HOURS}
                시간입니다.
              </p>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className={`${labelClass} mb-3`}>추가 옵션</legend>
              <div className="flex flex-col gap-2">
                {options.map((option) => {
                  const available = isOptionAvailable(
                    option.id,
                    estimateInput.spaces,
                  );
                  return (
                    <label
                      key={option.id}
                      className={`${optionClass} items-start ${
                        available ? "" : "cursor-not-allowed opacity-40"
                      }`}
                    >
                      <input
                        type="checkbox"
                        name="options"
                        value={option.id}
                        disabled={!available}
                        className="mt-1 accent-foreground"
                      />
                      <span className="flex flex-col">
                        {/* Fixed-width columns keep the prices right-aligned
                            with each other, a step away from the names. */}
                        <span className="flex items-baseline gap-4">
                          <span className="w-36">{option.name}</span>
                          <span className="w-28 text-right text-[13px] sm:text-sm text-foreground/75 tabular-nums">
                            + {won(option.price)}
                          </span>
                        </span>
                        {/* While locked, the reason replaces the note. */}
                        {available ? (
                          option.note && (
                            <span className="text-xs text-foreground/75">
                              {option.note}
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-foreground">
                            카페를 이용하는 경우 선택할 수 없습니다.
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className={`${labelClass} mb-3`}>음료 주문</legend>
              <div className="flex items-center gap-6">
                <label className={optionClass}>
                  <input
                    type="radio"
                    name="drinkOrder"
                    value="yes"
                    checked={drinkOrder === "yes"}
                    onChange={() => setDrinkOrder("yes")}
                    className="accent-foreground"
                  />
                  O
                </label>
                <label className={optionClass}>
                  <input
                    type="radio"
                    name="drinkOrder"
                    value="no"
                    checked={drinkOrder === "no"}
                    onChange={() => setDrinkOrder("no")}
                    className="accent-foreground"
                  />
                  X
                </label>
                <button
                  type="button"
                  onClick={() => setMenuOpen(true)}
                  className="ml-2 text-[11px] font-normal text-foreground/80 underline underline-offset-4 transition-colors hover:text-foreground"
                >
                  메뉴 보기 →
                </button>
              </div>
              <FieldError show={errors.has("drinkOrder")} />

              {drinkOrder === "yes" && (
                <div className="mt-2 flex flex-col gap-3">
                  <span className="text-sm sm:text-[15px] font-semibold text-foreground">
                    희망 수령 시간
                  </span>
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    {["오전 촬영 시작 시", "점심", "둘 다"].map((time) => (
                      <label key={time} className={optionClass}>
                        <input
                          type="radio"
                          name="drinkTime"
                          value={time}
                          className="accent-foreground"
                        />
                        {time}
                      </label>
                    ))}
                  </div>
                  <FieldError show={errors.has("drinkTime")} />
                </div>
              )}

              <p className="text-xs leading-relaxed text-foreground/60">
                음료 준비를 위해 직원이 따로 출근합니다.{" "}
                {/* Mobile: one sentence per line instead of a mid-sentence wrap. */}
                <br className="sm:hidden" />
                촬영팀 전체 주문을 모아서 한 번에 알려주세요.
                <br />
                주문 취소는 촬영 전날까지 가능합니다. (당일 취소 불가)
              </p>
            </fieldset>

            <div className="flex flex-col gap-2">
              <label className={labelClass} htmlFor="message">
                촬영 정보{" "}
                <span className={labelHintClass}>(촬영 종류, 궁금한 점)</span>
              </label>
              <textarea
                id="message"
                name="message"
                rows={5}
                className={fieldClass}
              />
            </div>

            <EstimateBox input={estimateInput} />

            {sendFailed && (
              <p className="text-sm text-red-600">
                전송에 실패했습니다. 잠시 후 다시 시도하거나 인스타그램 DM으로
                문의해 주세요.
              </p>
            )}

            <button
              type="submit"
              disabled={sending}
              className="mt-4 w-full bg-foreground py-4 text-sm font-semibold tracking-[0.2em] text-background transition-opacity hover:opacity-80 disabled:opacity-50"
            >
              {sending ? "보내는 중…" : "문의 보내기"}
            </button>
          </form>
        )}
      </main>

      {menuOpen && <MenuViewer onClose={closeMenu} />}
    </div>
  );
}
