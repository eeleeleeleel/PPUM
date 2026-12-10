// Studio rates, shared by the Guidelines booking table, the inquiry
// estimate and the inquiry API. All prices are per hour unless noted, VAT
// excluded. Change prices here only.

export type Space = "courtyard" | "cafe";
export type Option = "earlyCafe" | "outdoor";

export const MIN_HOURS = 3;
export const EXTRA_GUEST_PER_HOUR = 10_000;
export const DEPOSIT = 300_000;

// The studio is always included; the courtyard and café add to it, and
// choosing both is the full rental.
export const plans = [
  { name: "스튜디오", spaces: [] as Space[], price: 200_000, baseGuests: 10 },
  {
    name: "스튜디오 + 중정",
    spaces: ["courtyard"] as Space[],
    price: 250_000,
    baseGuests: 10,
  },
  {
    name: "스튜디오 + 카페",
    spaces: ["cafe"] as Space[],
    price: 300_000,
    baseGuests: 10,
  },
  {
    name: "전체 대관",
    spaces: ["courtyard", "cafe"] as Space[],
    price: 400_000,
    baseGuests: 30,
  },
];

// Listed in the order the inquiry form shows them.
export const spaceLabels: Record<Space, string> = {
  cafe: "카페",
  courtyard: "중정",
};

// Options that cannot be combined with a space: shooting in the café before
// it opens only makes sense when the café is not booked anyway.
export const optionExcludedBy: Partial<Record<Option, Space>> = {
  earlyCafe: "cafe",
};

export const isOptionAvailable = (option: Option, spaces: Space[]) => {
  const space = optionExcludedBy[option];
  return !space || !spaces.includes(space);
};

// Flat fees, charged once per booking.
export const options: {
  id: Option;
  name: string;
  note?: string;
  price: number;
}[] = [
  {
    id: "earlyCafe",
    name: "카페 오픈 전 촬영",
    note: "12시 오픈 전까지 카페 사용 후 스튜디오로 이동",
    price: 300_000,
  },
  { id: "outdoor", name: "야외 촬영", price: 300_000 },
];

export const refunds = [
  { when: "촬영 14일 전까지", refund: "전액 환불" },
  { when: "촬영 13~8일 전", refund: "50% 환불" },
  { when: "촬영 7~3일 전", refund: "30% 환불" },
  { when: "촬영 2일 전 ~ 당일", refund: "환불 불가" },
];

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export function planFor(spaces: Space[]) {
  const has = (s: Space) => spaces.includes(s);
  return plans.find(
    (p) => p.spaces.length === new Set(spaces).size && p.spaces.every(has),
  )!;
}

// "HH:MM" → minutes after midnight; "24:00" is allowed as an end time.
export function toMinutes(time: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes <= 24 * 60 ? minutes : null;
}

export type EstimateInput = {
  spaces: Space[];
  options: Option[];
  guests: number;
  startTime: string;
  endTime: string;
};

export type EstimateLine = { label: string; detail?: string; amount: number };

export type Estimate = {
  plan: (typeof plans)[number];
  hours: number;
  billedHours: number;
  lines: EstimateLine[];
  total: number;
};

// Returns null until the times describe a real span.
export function estimate(input: EstimateInput): Estimate | null {
  const start = toMinutes(input.startTime);
  const end = toMinutes(input.endTime);
  if (start === null || end === null || end <= start) return null;

  const hours = (end - start) / 60;
  const billedHours = Math.max(hours, MIN_HOURS);
  const plan = planFor(input.spaces);
  const lines: EstimateLine[] = [
    {
      label: plan.name,
      detail: `${won(plan.price)} × ${billedHours}시간`,
      amount: plan.price * billedHours,
    },
  ];

  const extraGuests = Math.max(0, Math.floor(input.guests) - plan.baseGuests);
  if (extraGuests > 0) {
    lines.push({
      label: `인원 추가 ${extraGuests}인`,
      detail: `${won(EXTRA_GUEST_PER_HOUR)} × ${extraGuests}인 × ${billedHours}시간`,
      amount: EXTRA_GUEST_PER_HOUR * extraGuests * billedHours,
    });
  }

  for (const option of options) {
    if (
      input.options.includes(option.id) &&
      isOptionAvailable(option.id, input.spaces)
    ) {
      lines.push({ label: option.name, amount: option.price });
    }
  }

  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  return { plan, hours, billedHours, lines, total };
}

// Plain-text version for the inquiry email.
export function estimateText(e: Estimate) {
  return [
    ...e.lines.map(
      (l) => `${l.label}${l.detail ? ` (${l.detail})` : ""}: ${won(l.amount)}`,
    ),
    `예상 금액: ${won(e.total)} (VAT 별도)`,
    ...(e.hours < MIN_HOURS
      ? [`※ 이용 ${e.hours}시간 → 최소 ${MIN_HOURS}시간 기준으로 계산`]
      : []),
  ].join("\n");
}
