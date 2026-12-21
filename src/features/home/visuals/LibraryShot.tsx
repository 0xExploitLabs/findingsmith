import { Search } from "lucide-react";
import { LIBRARY } from "../../../data/library";
import { Button, Kbd } from "../../../ui/primitives";
import { FilterBar } from "../../library/FilterBar";
import { builtInItem, bySeverity, type Filters, kindCounts, NO_FILTERS } from "../../library/items";
import { Row } from "../../library/LibraryRow";

const ITEMS = LIBRARY.map(builtInItem);
const FILTERS: Filters = { ...NO_FILTERS, query: "", kind: "Web" };
const WEB = bySeverity(ITEMS.filter((item) => item.kind === "Web"));
const noop = () => {};

/** The library picker on its Web tab, two findings ticked, drawn from the real library. */
export function LibraryList({ rows, ticked = [] }: { rows: number; ticked?: number[] }) {
  return (
    <div className="p-1.5">
      {WEB.slice(0, rows).map((item, i) => (
        <Row
          key={item.id}
          item={item}
          highlighted={i === ticked[0]}
          ticked={ticked.includes(i)}
          inReport={false}
          onHighlight={noop}
          onToggle={noop}
          onAdd={noop}
        />
      ))}
    </div>
  );
}

export function LibraryShot() {
  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
        <p className="text-[15px] font-semibold leading-6">Library</p>
        <span className="flex h-control min-w-0 flex-1 items-center gap-2 rounded-control border border-line-strong px-2.5 text-ink-faint">
          <Search className="size-4 shrink-0" />
          Search titles, CWE or tags
        </span>
      </div>
      <FilterBar
        filters={FILTERS}
        onChange={noop}
        counts={kindCounts(ITEMS, FILTERS)}
        categories={[]}
        ownCount={0}
        shown={WEB.length}
        total={ITEMS.length}
      />
      <LibraryList rows={7} ticked={[0, 2]} />
      <div className="flex items-center gap-2 border-t border-line px-4 py-2.5">
        <span className="mr-auto text-ui text-ink">2 selected</span>
        <Kbd>Enter</Kbd>
        <Button variant="primary">Add 2 findings</Button>
      </div>
    </>
  );
}

/** How many findings the library holds, as the page says it. */
export const LIBRARY_COUNT = LIBRARY.length;
