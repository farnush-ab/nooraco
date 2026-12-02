import { runAll } from "./harness";
import { PAGES } from "./smoke.e2e";
import { ADMIN_PAGES } from "./admin.e2e";

runAll([...PAGES, ...ADMIN_PAGES]).catch((err) => {
  console.error(err);
  process.exit(1);
});
