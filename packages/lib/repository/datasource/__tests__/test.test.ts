/*********************************************************************
 * Copyright (c) 2025 Contributors to the Eclipse Foundation.
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *
 * Contributors:
 *   Smart City Jena
 * ********************************************************************/

import { describe, test, expect } from 'vitest';
import { WORKSPACE, WorkspaceImpl } from 'org.eclipse.daanse.board.app.lib.model.workspace';
import { wireRepositories } from '../../../../../test/support/wiring';

const testSymbol = Symbol.for('TestClass');

class TestClass {
  public testProperty: string = 'test';
  static validateConfiguration() {
    return true;
  }
}

/*
 * The repository resolves a type entry's identifier through the registry it
 * was given, and a symbol's description is the service id - so the stand-in
 * factory is registered under exactly that name.
 */
const { services, datasourceRepository } = wireRepositories();
services.register(testSymbol.description!, () => new TestClass());

describe('DatasourceRepository Tests', () => {
  test('registers datasource types and datasources correctly', () => {
    datasourceRepository.registerDatasourceType('test', {
      Store: testSymbol,
      Preview: null as any,
      Settings: null as any,
    });

    datasourceRepository.registerDatasource('test-id', 'test', {
      url: 'null',
      type: 'test',
    });

    const datasourcesRegistered = datasourceRepository.registeredDatasources;
    expect(datasourcesRegistered.length).toBe(1);
    expect(datasourcesRegistered[0]).toBe('test');

    const ds = datasourceRepository.getDatasource('test-id');
    expect(ds).toBeInstanceOf(TestClass);
  });
});

describe('a source whose type arrives later (#1230)', () => {
  test('is kept and becomes usable once its type registers', () => {
    const lateSymbol = Symbol.for('LateClass');
    services.register(lateSymbol.description!, (config: unknown) => ({ config }));

    datasourceRepository.registerDatasource('late-id', 'late', { type: 'late', url: 'u' });
    expect(() => datasourceRepository.getDatasource('late-id')).toThrow();

    datasourceRepository.registerDatasourceType('late', {
      Store: lateSymbol,
      Preview: null as any,
      Settings: null as any,
    });

    const ds = datasourceRepository.getDatasource('late-id') as unknown as { config: { url: string } };
    expect(ds.config.url).toBe('u');
    expect(datasourceRepository.getDatasourceType('late-id')).toBe('late');
  });
});

describe('a composer whose source waits for its type', () => {
  test('waits with it, instead of failing the board, and is built after it', () => {
    services.register('ComposerClass', (config: { connectedDatasources: string[] }) => ({
      sources: config.connectedDatasources.map(uid => datasourceRepository.getDatasource(uid)),
    }));
    services.register('SourceClass', () => ({ source: true }));
    const entry = (name: string) => ({ Store: Symbol.for(name), Preview: null as any, Settings: null as any });
    datasourceRepository.registerDatasourceType('composer', entry('ComposerClass'));

    datasourceRepository.registerDatasource('slow-source', 'slow', {});
    datasourceRepository.registerDatasource('composed', 'composer', { connectedDatasources: ['slow-source'] });
    datasourceRepository.registerDatasource('composed-twice', 'composer', { connectedDatasources: ['composed'] });
    expect(() => datasourceRepository.getDatasource('composed')).toThrow('waits');

    datasourceRepository.registerDatasourceType('slow', entry('SourceClass'));
    expect((datasourceRepository.getDatasource('composed') as any).sources).toEqual([{ source: true }]);
    expect((datasourceRepository.getDatasource('composed-twice') as any).sources).toHaveLength(1);
  });
});

describe('a stored board', () => {
  test('opens whichever order its composers stand in, one reading another', () => {
    const { services, datasourceRepository: repository } = wireRepositories();
    services.register(WORKSPACE as unknown as string, new WorkspaceImpl());
    services.register('PlainStore', () => ({ destroy() {} }));
    services.register('ComposedStore', (config: { connectedDatasources: string[] }) => ({
      sources: config.connectedDatasources.map(uid => repository.getDatasource(uid)),
      destroy() {},
    }));
    const entry = (name: string) => ({ Store: Symbol.for(name), Preview: null as any, Settings: null as any });
    repository.registerDatasourceType('plain', entry('PlainStore'));
    repository.registerDatasourceType('chart', entry('ComposedStore'));
    repository.registerDatasourceType('datatable', entry('ComposedStore'));

    repository.setDatasources([
      { uid: 'outer', name: 'outer', type: 'chart', config: { connectedDatasources: ['inner'] } },
      { uid: 'inner', name: 'inner', type: 'datatable', config: { connectedDatasources: ['base'] } },
      { uid: 'base', name: 'base', type: 'plain', config: {} },
    ] as any);
    expect((repository.getDatasource('outer') as any).sources).toEqual([repository.getDatasource('inner')]);
  });
});

describe('a source that cannot be built yet', () => {
  test('keeps none of the others from being built', () => {
    const { services, datasourceRepository } = wireRepositories();
    services.register(WORKSPACE, new WorkspaceImpl());
    services.register('BrokenStore', () => {
      throw new Error('nothing composed yet');
    });
    services.register('SoundStore', () => new TestClass());
    const type = (id: string) => ({ Store: Symbol.for(id), Preview: null as any, Settings: null as any });
    datasourceRepository.registerDatasourceType('broken', type('BrokenStore'));
    datasourceRepository.registerDatasourceType('sound', type('SoundStore'));
    expect(() =>
      datasourceRepository.setDatasources([
        { uid: 'b', name: 'b', type: 'broken', config: {} },
        { uid: 's', name: 's', type: 'sound', config: {} },
      ] as any),
    ).not.toThrow();
    expect(datasourceRepository.getDatasource('s')).toBeInstanceOf(TestClass);
    expect(() => datasourceRepository.rebuildLive()).not.toThrow();
  });
});
