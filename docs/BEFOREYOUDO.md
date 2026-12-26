# BeforeYouDo

No AI is used. Scenarios, explanations and insights come from fixed rules in `shared/`.

## How the numbers are made
- **Your numbers:** averages of up to three full months of records. Unplanned income is left out. Bills come from the bills list, debts from the debts list. Each number shows its source and can be changed.
- **Projection:** month by month for up to 5 years, in centavos. Income − spending − bills − debts − installment − new monthly costs.
- **Installments:** interest on the remaining balance, or add-on interest on the full amount.
- **Investments:** a yearly return, compounded monthly. It is always marked as uncertain.
- **Comparison period:** at least a year, or until the last payment in any scenario (up to 5 years).
- **Not counted:** inflation, taxes, fees, penalties, and interest on a shortage.

## Risk
| Level | When |
|---|---|
| High | Money goes below zero, a month costs more than you earn, or debts and installments pass 40% of income |
| Medium | Less than 10% of income is left, the emergency fund target is broken, debts pass 30%, payments last over 24 months, the goal is not reached, or returns are uncertain |
| Low | None of these |

These limits are rules of thumb, set in `evaluate()` in `shared/engine.ts`.

## Alternate realities
A scenario stores only what differs from its parent, so changing the parent also updates its alternates.

## Tables
| Table | Holds |
|---|---|
| `decisions` | The decision, the numbers used that day, guesses, insights, your choice, dates |
| `scenarios` | Parent, changed values, and the calculated result. Deleted together with the decision |

## API
Called like the others: `POST /api/<action>` with `{"args": [token, ...]}`.

| Action | Arguments after the token |
|---|---|
| `simContext`, `simList`, `simApplyOptions` | none |
| `simGet`, `simDelete` | id |
| `simSave` | decision with scenarios, last `updated` value (null for a new one) |
| `simApply` | id, scenario id, what to add, budget version. The only one that writes real records |
