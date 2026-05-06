import { Dataset } from '../entities/dataset';

export const DATASET_REPOSITORY = Symbol('DatasetRepository');

export interface DatasetRepository {
  list(): Promise<Dataset[]>;
}
