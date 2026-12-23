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
 **********************************************************************/

import { forwardedQueries, type QueryDescribing, type QueryDetails } from 'org.eclipse.daanse.board.app.lib.core'
import { BaseDatasource, IBaseConnectionConfiguration, type ConfigurationOf, type NotifyReason } from 'org.eclipse.daanse.board.app.lib.datasource.base'
import { composeTables } from 'org.eclipse.daanse.board.app.lib.xmla.answer'
import { identifier, DatasourceRepository, IDatasourceRepository } from 'org.eclipse.daanse.board.app.lib.api.datasource';

export interface IDataTableComposerConfiguration extends ConfigurationOf<IBaseConnectionConfiguration> {
  connectedDatasources: string[];
  composeBy: string;
  name: string;
  type: string;
  uid: string;
}

export class DataTableComposer extends BaseDatasource implements QueryDescribing {
  /**
   * Dependencies arrive through the constructor - the factory in this
   * package's activate passes them from the registry. No global lookups.
   */
  constructor(
    private readonly datasourceRepository: DatasourceRepository,
  ) {
    super()
  }

  destroy(): void {
    console.log("Destroying DataTableComposer");
  }

  private connectedDatasources: string[] = [];
  private listening: Array<void | (() => void)> = [];

  /* The statements behind the data: those of the sources this composes. */
  private readonly forwarded = forwardedQueries(() =>
    this.connectedDatasources.filter(Boolean).map((id) => this.datasourceRepository.getDatasource(id)),
  )

  queryLanguages(): QueryDetails['language'][] {
    return this.forwarded.queryLanguages()
  }

  queryDetails(): QueryDetails[] {
    return this.forwarded.queryDetails()
  }

  onQueryDetails(listener: () => void): () => void {
    return this.forwarded.onQueryDetails(listener)
  }
  private composeBy: string = '';

  // TODO: find a better way to do this
  public static availableTypes = ['rest', "csv", "xmla"];

  init(configuration: IDataTableComposerConfiguration) {
    super.init(configuration)

    this.connectedDatasources = configuration.connectedDatasources;

    /*
       * Only passed on: whoever shows this asks for the data then, and is
       * told if a source fails. Asked here first, a failing source threw
       * and nobody heard of it - the old numbers stayed.
       */
      const updateFn = (reason?: NotifyReason) => this.notify(reason);
      // Configured again, it listens once - and no longer to a source it was taken off.
      this.listening.forEach(stop => stop?.());

    const datasourceRepository = this.datasourceRepository

    this.listening = this.connectedDatasources
      .filter((datasourceId) => datasourceId)
      .map(function (ds) {
        const datasource = datasourceRepository.getDatasource(ds);
        return datasource.subscribe(updateFn)
      });

    this.composeBy = configuration.composeBy;
  }

  async getData(type: string): Promise<any> {
    if (!this.composeBy) return null;

    const datasourceRepository = this.datasourceRepository
    const data = await Promise.all(
      this.connectedDatasources
        .filter((datasourceId) => datasourceId)
        .map(async (datasourceId) => {
          if (!datasourceRepository) {
            throw new Error('DatasourceRepository is not provided to DataSource Classes');
          }
          const datasourceInstance = datasourceRepository.getDatasource(datasourceId);

          return await datasourceInstance.getData('DataTable');
        })
    );

    if (type === "DataTable") {
      return composeTables(data, this.composeBy);
    } else {
      console.warn("Invalid data type");
      return;
    }
  }

  async getOriginalData() {
      return [];
  }

  callEvent(event: string, params: any) {
    console.warn(`Event "${event}" is not available for this type of store`, params)
  };

  static async getHeaders(connectedDatasources: string[], datasourceRepository: IDatasourceRepository, composeBy?: string): Promise<string[]> {
    const data = await Promise.all(
      connectedDatasources
        .filter((datasourceId) => datasourceId)
        .map(async (datasourceId) => {
          if (!datasourceRepository) {
            throw new Error('DatasourceRepository is not provided to DataSource Classes');
          }
          const datasourceInstance = datasourceRepository.getDatasource(datasourceId);

          return await datasourceInstance.getData('DataTable');
        })
    );

    // Composed as the data will be, so that a column that stands twice can be picked under either name.
    if (composeBy) return composeTables(data, composeBy).headers;
    return [...new Set(data.flatMap((table: any) => (table?.headers ?? []) as string[]))];
  }

  static validateConfiguration(config: any): boolean {
    if (!config.connectedDatasources) return false;
    return true;
  }
}
