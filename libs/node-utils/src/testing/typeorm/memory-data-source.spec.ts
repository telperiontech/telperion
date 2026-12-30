import { EntityMetadataNotFoundError, type DataSource } from 'typeorm';

import { MemoryDataSource } from './memory-data-source';
import { MemoryRepository } from './memory-repository';

class Note {
  id!: string;
  text!: string;
}

class Tag {
  id!: string;
  name!: string;
}

describe('MemoryDataSource', () => {
  let db: MemoryDataSource;
  let notes: MemoryRepository<Note>;
  let tags: MemoryRepository<Tag>;

  beforeEach(() => {
    db = new MemoryDataSource();
    notes = db.register(Note);
    tags = db.register(Tag);
  });

  it('should return the registered repository', () => {
    expect(notes).toBeInstanceOf(MemoryRepository);
    expect(db.repository(Note)).toBe(notes);
    expect(db.getRepository(Note)).toBe(notes);
    expect(db.manager.getRepository(Note)).toBe(notes);
    expect(db.asDataSource().getRepository(Note)).toBe(notes);
  });

  it('should insert and upsert with the manager', async () => {
    await db.manager.insert(Note, { id: 'n1', text: 'a' });
    await db.manager.upsert(Note, { id: 'n1', text: 'b' }, ['id']);

    expect(notes.rows).toEqual([{ id: 'n1', text: 'b' }]);
  });

  it('should pass the options to the repository', async () => {
    const dated = new MemoryDataSource().register<Note & { createdAt?: Date }>(Note, { createDateColumn: 'createdAt' });

    expect((await dated.save({ id: 'n1', text: 'a' })).createdAt).toBeInstanceOf(Date);
  });

  it('should replace a repository registered again', () => {
    const replacement = db.register(Note);

    expect(db.repository(Note)).toBe(replacement);
    expect(replacement).not.toBe(notes);
  });

  it('should throw EntityMetadataNotFoundError for entities that are not registered', () => {
    expect(() => new MemoryDataSource().getRepository(Note)).toThrow(EntityMetadataNotFoundError);
    expect(() => new MemoryDataSource().repository('Note')).toThrow(EntityMetadataNotFoundError);
  });

  it('should hand out the registered repositories inside transactions', async () => {
    const dataSource: DataSource = db.asDataSource();

    await dataSource.transaction(async manager => {
      await manager.getRepository(Note).save({ id: 'n1', text: 'a' });
    });

    expect(notes.rows).toEqual([{ id: 'n1', text: 'a' }]);
  });

  it('should resolve with the result of the work', async () => {
    await expect(db.transaction(async () => 42)).resolves.toBe(42);
    await expect(db.manager.transaction('READ COMMITTED', async () => 'done')).resolves.toBe('done');
  });

  it("should accept only TypeORM's isolation levels", async () => {
    // @ts-expect-error not an isolation level
    await expect(db.transaction('EVENTUALLY', async () => 1)).resolves.toBe(1);
  });

  it('should roll back every repository when the work rejects', async () => {
    await notes.save({ id: 'n1', text: 'before' });

    await expect(
      db.transaction('SERIALIZABLE', async manager => {
        await manager.getRepository(Note).update('n1', { text: 'after' });
        await manager.getRepository(Tag).save({ id: 't1', name: 'x' });

        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(notes.rows).toEqual([{ id: 'n1', text: 'before' }]);
    expect(tags.rows).toEqual([]);
  });

  it('should roll back when the work throws synchronously', async () => {
    await notes.save({ id: 'n1', text: 'before' });

    await expect(
      db.asDataSource().transaction(manager => {
        manager.getRepository(Note).update('n1', { text: 'after' });

        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');

    expect(notes.rows).toEqual([{ id: 'n1', text: 'before' }]);
  });

  it('should restore removed rows', async () => {
    await notes.save([{ id: 'n1', text: 'a' }, { id: 'n2', text: 'b' }]);

    await expect(
      db.transaction(async manager => {
        await manager.getRepository(Note).delete('n1');

        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(notes.rows).toEqual([{ id: 'n1', text: 'a' }, { id: 'n2', text: 'b' }]);
  });

  it('should keep the changes of a transaction that succeeds', async () => {
    await notes.save({ id: 'n1', text: 'before' });

    await db.transaction(manager => manager.getRepository(Note).update('n1', { text: 'after' }));

    expect(notes.rows).toEqual([{ id: 'n1', text: 'after' }]);
  });

  it('should roll back only the failed inner transaction', async () => {
    await db.transaction(async manager => {
      await manager.getRepository(Note).save({ id: 'n1', text: 'outer' });
      await manager
        .transaction(async inner => {
          await inner.getRepository(Note).save({ id: 'n2', text: 'inner' });

          throw new Error('inner');
        })
        .catch(() => undefined);
    });

    expect(notes.rows).toEqual([{ id: 'n1', text: 'outer' }]);
  });
});
