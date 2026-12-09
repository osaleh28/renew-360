export type SupplyInputs = {
  quantity: string;
  dailyUse: string;
};

export const supplyInputMaxLength = 32;
const emptyInputs: Readonly<SupplyInputs> = { quantity: "", dailyUse: "" };

export function medicationSupplyStorageKey(patientId: string, medicationId: string) {
  return "renew360:medsafe-supply:" + JSON.stringify([patientId, medicationId]);
}

function parseQuantity(value: string) {
  if (value.length > supplyInputMaxLength || !/^\d+$/.test(value)) return undefined;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) ? quantity : undefined;
}

function parseDailyUse(value: string) {
  if (value.length > supplyInputMaxLength || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return undefined;
  const [whole, fraction = ""] = value.split(".");
  const amount = BigInt(whole + fraction);
  if (amount <= BigInt(0)) return undefined;
  return { amount, scale: BigInt(10) ** BigInt(fraction.length) };
}

export function calculateMedicationSupply(inputs: SupplyInputs) {
  const quantityText = inputs.quantity.trim();
  const dailyUseText = inputs.dailyUse.trim();
  const quantity = parseQuantity(quantityText);
  const dailyUse = parseDailyUse(dailyUseText);

  return {
    invalidQuantity: quantityText !== "" && quantity === undefined,
    invalidDailyUse: dailyUseText !== "" && dailyUse === undefined,
    // Integer division floors the exact decimal ratio without rounding at whole-day boundaries.
    fullDays: quantity === undefined || dailyUse === undefined ? undefined
      : (BigInt(quantity) * dailyUse.scale) / dailyUse.amount,
  };
}

export function readSupplyInputs(snapshot: string | null): SupplyInputs {
  if (snapshot !== null) {
    try {
      const value: unknown = JSON.parse(snapshot);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const { quantity, dailyUse } = value as Partial<Record<keyof SupplyInputs, unknown>>;
        const quantityText = typeof quantity === "string" ? quantity.trim() : "";
        const dailyUseText = typeof dailyUse === "string" ? dailyUse.trim() : "";
        return {
          quantity: parseQuantity(quantityText) === undefined ? "" : quantityText,
          dailyUse: parseDailyUse(dailyUseText) === undefined ? "" : dailyUseText,
        };
      }
    } catch {
      // Ignore unreadable browser data.
    }
  }
  return { ...emptyInputs };
}
