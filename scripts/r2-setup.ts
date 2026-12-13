import { ensureBucket, r2Config } from "../src/lib/storage";

async function main() {
  const config = r2Config();
  if (!config) {
    console.error(
      "R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET."
    );
    process.exit(1);
  }
  const result = await ensureBucket();
  console.log(
    `Bucket "${config.bucket}" ${result === "created" ? "created" : "already exists"} for account ${config.accountId}.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
