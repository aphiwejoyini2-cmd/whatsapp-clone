export type DemoWalletAccount = { id: string; name: string; balance: number };
export type DemoWalletTransaction = { id: string; fromId: string; toId: string; amount: number; note: string; createdAt: string };
export type DemoWalletState = { accounts: DemoWalletAccount[]; transactions: DemoWalletTransaction[] };
export type ChatPayment = { amount: number; note: string };

export const DEMO_WALLET_KEY = "lingo:wallet-demo:v1";

const DEFAULT_ACCOUNTS: DemoWalletAccount[] = [
  { id: "you", name: "You", balance: 2450.75 },
  { id: "amina", name: "Amina Dlamini", balance: 620 },
  { id: "leo", name: "Leo Martins", balance: 385.5 },
  { id: "zara", name: "Zara Patel", balance: 940.25 },
];

function readWallet(): DemoWalletState {
  try {
    const saved = localStorage.getItem(DEMO_WALLET_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as DemoWalletState;
      if (Array.isArray(parsed.accounts) && parsed.accounts.length > 0 && Array.isArray(parsed.transactions)) return parsed;
    }
  } catch { /* Use the starting demo balance if saved data is unreadable. */ }
  return { accounts: DEFAULT_ACCOUNTS.map((account) => ({ ...account })), transactions: [] };
}

export function getDemoWalletBalance() {
  return readWallet().accounts.find((account) => account.id === "you")?.balance ?? 0;
}

export function formatDemoMoney(amount: number) {
  return new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" }).format(amount);
}

export function parseChatPaymentText(text: string): ChatPayment | undefined {
  const match = text.match(/^💸 Payment sent · (.+?)(?: · (.*))?$/u);
  if (!match) return undefined;
  const amountText = match[1].replace(/[^\d.,-]/g, "");
  const lastComma = amountText.lastIndexOf(",");
  const lastDot = amountText.lastIndexOf(".");
  const normalized = lastComma >= 0 && lastDot >= 0
    ? lastComma > lastDot ? amountText.replace(/\./g, "").replace(",", ".") : amountText.replace(/,/g, "")
    : lastComma >= 0 ? amountText.replace(",", ".") : amountText;
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount > 0 ? { amount, note: match[2]?.trim() ?? "" } : undefined;
}

export function sendDemoPayment(contact: { id: string; name: string }, amount: number, note: string) {
  const wallet = readWallet();
  const sender = wallet.accounts.find((account) => account.id === "you");
  if (!sender) return { ok: false as const, error: "Your demo wallet is unavailable." };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false as const, error: "Enter an amount greater than zero." };
  if (amount > sender.balance) return { ok: false as const, error: "There isn’t enough demo balance for this payment." };

  const recipientId = wallet.accounts.some((account) => account.id === contact.id) ? contact.id : `contact-${contact.id}`;
  if (recipientId === sender.id) return { ok: false as const, error: "Choose a different contact." };
  const recipient = wallet.accounts.find((account) => account.id === recipientId);
  const roundedAmount = Math.round(amount * 100) / 100;
  const transaction: DemoWalletTransaction = {
    id: crypto.randomUUID(), fromId: sender.id, toId: recipientId,
    amount: roundedAmount, note: note.trim(), createdAt: new Date().toISOString(),
  };
  const next: DemoWalletState = {
    accounts: [
      ...wallet.accounts.map((account) => account.id === sender.id
        ? { ...account, balance: Math.round((account.balance - roundedAmount) * 100) / 100 }
        : account.id === recipientId
          ? { ...account, balance: Math.round((account.balance + roundedAmount) * 100) / 100 }
          : account),
      ...(!recipient ? [{ id: recipientId, name: contact.name, balance: roundedAmount }] : []),
    ],
    transactions: [transaction, ...wallet.transactions],
  };
  localStorage.setItem(DEMO_WALLET_KEY, JSON.stringify(next));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(DEMO_WALLET_KEY);
    channel.postMessage(next);
    channel.close();
  }
  return { ok: true as const, transaction };
}
