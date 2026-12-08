import { DateRange, IssueCollector, Occupancy } from '../../../shared/kernel/index.js';
import { AvailabilityFilters, type FiltersInput } from './availability-filters.js';

export interface StaySearchInput {
  readonly checkIn: string;
  readonly checkOut: string;
  readonly occupancy: { readonly adults: number; readonly childrenAges?: readonly number[] };
  readonly filters?: FiltersInput;
}

/** A guest search: dates, occupancy and filters, all validated together. */
export class StaySearch {
  private constructor(
    readonly stay: DateRange,
    readonly occupancy: Occupancy,
    readonly filters: AvailabilityFilters,
  ) {}

  static create(input: StaySearchInput, knownPoiIds: ReadonlySet<string>): StaySearch {
    const issues = new IssueCollector();
    const stay = issues.attempt(() => DateRange.create(input.checkIn, input.checkOut));
    const occupancy = issues.attempt(() => Occupancy.create(input.occupancy.adults, input.occupancy.childrenAges ?? []), '/occupancy');
    const filters = issues.attempt(() => AvailabilityFilters.create(input.filters ?? {}, knownPoiIds), '/filters');
    issues.throwIfAny();
    return new StaySearch(stay!, occupancy!, filters!);
  }
}
