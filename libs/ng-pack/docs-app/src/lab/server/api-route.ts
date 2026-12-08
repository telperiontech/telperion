/** What a route answers, and a note for the server log */
export interface ApiReply {
	response: Response;
	note?: string;
}

/** A route of the demo API, by `<METHOD> <path>` */
export type ApiRoute = (request: Request, url: URL) => Promise<ApiReply>;

/** The routes of one area of the demo API */
export type ApiRoutes = Record<string, ApiRoute>;

export class ApiReplies {
	/** A JSON answer */
	static json(status: number, body: unknown, note?: string): ApiReply {
		return { response: Response.json(body, { status }), note };
	}
}
