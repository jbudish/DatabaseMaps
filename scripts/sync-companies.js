const { fetchAllRecords } = require("./airtable");

const BASE_ID = "appK0kZ3NoUZhIjCr";
const TABLE_NAME = "Companies";
const TOKEN = process.env.AIRTABLE_TOKEN;

if (!TOKEN) {
  console.error("Missing AIRTABLE_TOKEN environment variable.");
  process.exit(1);
}

const FIELDS = ["Company"];

async function main() {
  console.log("Fetching Companies...");
  const records = await fetchAllRecords({
    baseId: BASE_ID,
    tableName: TABLE_NAME,
    fields: FIELDS,
    token: TOKEN,
  });
  console.log(`Fetched ${records.length} records.`);

  const companies = records.map((r) => ({
    id: r.id,
    name: r.fields["Company"] || "",
  }));

  const fs = require("fs");
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/companies.json", JSON.stringify(companies));
  console.log("Wrote data/companies.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
