import { Migration } from '@mikro-orm/migrations';

export class Migration20261201050323 extends Migration {

  override name = 'Migration20261201050323';

  override isTransactional(): boolean {
    return false;
  }

  override up(): void | Promise<void> {
    this.addSql(`create index concurrently if not exists "IDX_settlement_transaction_nonce" on "settlement_transaction" ("chainId", "contractAddress", "nonce");`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index concurrently if exists "IDX_settlement_transaction_nonce";`);
  }

}
