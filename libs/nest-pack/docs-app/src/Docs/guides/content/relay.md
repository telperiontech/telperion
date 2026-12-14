Runs an outbox relay ([`PgRelay` of `@telperion/node-utils/pg`](/node-utils)) in a service with TypeORM: from bootstrap to shutdown it polls the outbox table and hands its rows, in the order of the sequence column and never past the outbox watermark, to the consumers, each inside the transaction that moves its cursor.

```typescript
import { type PgRelayConsumer, PgRelayModule } from '@telperion/nest-pack/relay';

@Injectable()
export class MailQueue implements PgRelayConsumer {
  readonly name = 'mailer'; // its row in relay_cursor

  consume(manager: EntityManager, events: readonly Record<string, unknown>[]) {
    return manager.insert(MailRecord, events.map(MailQueue.mail)); // commits with the cursor's move
  }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({ /* … */ }),
    PgRelayModule.forRoot({ imports: [MailModule], consumers: [MailQueue], table: 'outbox' }),
  ],
})
export class AppModule {}
```

- `consumers`: the injection tokens of the consumers, e.g. their classes; `imports` are the modules that export them. `PgRelayConsumer<E>` is a `PgRelay.Consumer` whose session is the transaction's `EntityManager`
- `table`, `column` (default `'seq'`): the outbox, for the watermark and the default source
- `source`: reads the outbox, e.g. entities with a repository: `{ read: (manager, { after, upTo, limit }) => manager.find(OutboxRecord, { where: { seq: And(MoreThan(after), LessThanOrEqual(upTo)) }, order: { seq: 'ASC' }, take: limit }), seq: event => event.seq }`. Without it the consumers get the rows as the driver gives them
- `poll` (default 1000 ms), `batch` (200), `restart` (5000 ms), `cursors` (`'relay_cursor'`), `dataSource` (the name of the TypeORM data source, when it is not the default one)
- A failed round (the database is away, a consumer rejects) is logged by the `PgRelay` logger and the relay starts again
- Every instance of the service may run it: one at a time feeds a consumer. Call `app.enableShutdownHooks()` so it stops at shutdown (`bootstrapService` does)
- The module exports the `PgRelay` and the `PgOutboxWatermark`; `PgRelayModule.CONSUMERS` is the token of the consumer list

The service's own migration creates the cursor table and one row per consumer; see [the relay's documentation](/node-utils) for the table and for what the outbox' writers must keep to.

