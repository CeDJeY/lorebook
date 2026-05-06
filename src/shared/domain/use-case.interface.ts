/**
 * A use case takes a typed argument and returns a typed response.
 * One method, one purpose. Compose use cases inside services or commands.
 */
export interface UseCase<Args, Response> {
  execute(props: Args): Promise<Response>;
}
