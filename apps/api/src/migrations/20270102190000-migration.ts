import { Migration } from '@mikro-orm/migrations';

export class Migration20270102190000 extends Migration {

  override name = 'Migration20270102190000';

  override up(): void | Promise<void> {
    this.addSql(`update "settings" set "listingMinimumDownlinkMbps" = 100, "listingMinimumUplinkMbps" = 20 where "listingMinimumDownlinkMbps" = 200 and "listingMinimumUplinkMbps" = 100;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`update "settings" set "listingMinimumDownlinkMbps" = 200, "listingMinimumUplinkMbps" = 100 where "listingMinimumDownlinkMbps" = 100 and "listingMinimumUplinkMbps" = 20;`);
  }

}
