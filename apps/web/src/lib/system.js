// Which installer fits this visitor? The answer only colours a button, so not knowing is fine.
// Phones and tablets get no answer: Android calls itself Linux and an iPad calls itself a Mac.
export function systemOf({ userAgent, maxTouchPoints = 0 }) {
  if (/Android|iPhone|iPad|Mobile/.test(userAgent)) return null;
  if (/Windows/.test(userAgent)) return 'Win';
  if (/Macintosh/.test(userAgent)) return maxTouchPoints > 1 ? null : 'Mac';
  return /Linux/.test(userAgent) ? 'Linux' : null;
}

// Every Mac browser says "Intel". Only Chrome and its relatives tell the truth when asked; otherwise both stay possible.
export async function macChip(userAgentData) {
  const { architecture } = await userAgentData?.getHighEntropyValues?.(['architecture']).catch(() => ({})) ?? {};
  return { arm: 'arm', x86: 'x86' }[architecture] ?? null;
}
