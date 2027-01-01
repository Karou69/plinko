// Symulacja wpiecia UI finalnego, baza 4fb9a72.
import { UI_FINAL, spendNeedsConfirm } from "../src/ui-final.js";

const checks = [
  ["AMOLED domyslnie", UI_FINAL.amoledDefault === true],
  ["banner zwiniety", UI_FINAL.bannerCollapsed === true],
  ["hamulec wydatkow", spendNeedsConfirm(60, 100) === true && spendNeedsConfirm(10, 100) === false],
  ["kolejka toastow max", UI_FINAL.toastQueueMax === 3]
];
let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failed += 1;
}
if (failed) process.exit(1);
