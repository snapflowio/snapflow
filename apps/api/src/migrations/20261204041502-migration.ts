import { Migration } from '@mikro-orm/migrations';

export class Migration20261204041502 extends Migration {

  override name = 'Migration20261204041502';

  override up(): void | Promise<void> {
    this.addSql(`update "docker_registry" set "url" = "repair"."endpoint", "updatedAt" = now()
from (
  select "targetId", "endpoint", lower(substring("endpoint" from '^https?://(?:[^/?#\\\\]*@)?([^:/?#\\\\]*)')) as "host"
  from (
    select "targetId", case
      when "entered" ~ '^https?://' then "entered"
      when "entered" like 'localhost%' or "entered" like '127.0.0.1%' then 'http://' || "entered"
      else 'https://' || "entered"
    end as "endpoint"
    from (
      select distinct on ("targetId") "targetId", "statusCode", rtrim(btrim("metadata" #>> '{body,url}'), '/') as "entered"
      from "audit_log"
      where "targetType" = 'docker_registry'
        and "action" in ('create', 'update')
        and "metadata" #>> '{body,url}' is not null
        and ("statusCode" is null or "statusCode" not between 400 and 499)
        and "targetId" in (select "id"::text from "docker_registry" where "url" = 'docker.io')
      order by "targetId", "createdAt" desc, "id" desc
    ) "latest"
    where "statusCode" between 200 and 299 and strpos(lower("entered"), 'docker.io') > 0
  ) "normalized"
) "repair"
where "docker_registry"."url" = 'docker.io'
  and "docker_registry"."id"::text = "repair"."targetId"
  and "repair"."host" not in ('docker.io', 'index.docker.io', 'registry-1.docker.io', 'registry.hub.docker.com');`);
  }

}
