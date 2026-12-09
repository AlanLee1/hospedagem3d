/** Public API of the availability module (used only by the composition root). */
export { SearchAvailability, type AvailabilitySearchResultDto } from './application/search-availability.js';
export type { RoomInventoryPort, ResortInventory } from './application/ports/room-inventory.js';
export type { ExactRoomPolicyPort, ExactRoomPolicyView } from './application/ports/exact-room-policy.js';
export type { AvailabilityCache } from './application/ports/availability-cache.js';
export { InMemoryAvailabilityCache, type InMemoryCacheOptions } from './adapters/out/cache/in-memory-availability-cache.js';
export { AvailabilityController } from './adapters/in/http/availability.controller.js';
export { RedisAvailabilityCache, type RedisCacheOptions } from './adapters/out/cache/redis-availability-cache.js';
