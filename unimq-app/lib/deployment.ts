export function isVercelDeployment() {
  return process.env.VERCEL === "1"
}
