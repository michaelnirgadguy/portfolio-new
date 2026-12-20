export function trialModel(req: Request) {
  const ref = req.headers.get("referer");
  if (!ref) return;
  try {
    const name = new URL(ref).searchParams.get("mimsyTrial");
    if (name === "luna") return "gpt-6-luna";
    if (name === "terra") return "gpt-6.1-terra";
    if (name === "mini") return "gpt-5.4-mini";
  } catch { return; }
}
