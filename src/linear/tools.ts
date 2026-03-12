import { tool } from "ai";
import { z } from "zod";
import { getLinearClient } from "./client.js";

const filterSchema = z.record(z.any());
const orderBySchema = z.any();

async function rawRequest<Data>(query: string, variables?: Record<string, unknown>) {
  const client = getLinearClient();
  const result = (await client.client.rawRequest(query, variables)) as {
    data: Data;
    errors?: { message: string }[];
  };
  if (result.errors?.length) {
    throw new Error(result.errors.map((err) => err.message).join("; "));
  }
  return result.data;
}

export function createLinearTools() {
  return {
    "linear.teams.list": tool({
      description: "List teams in Linear.",
      inputSchema: z
        .object({
          first: z.number().int().min(1).max(250).optional(),
          filter: filterSchema.optional(),
          orderBy: orderBySchema.optional()
        })
        .optional(),
      execute: async (input) => {
        const query = `
          query Teams($first: Int, $filter: TeamFilter, $orderBy: TeamOrderBy) {
            teams(first: $first, filter: $filter, orderBy: $orderBy) {
              nodes { id name key description }
            }
          }
        `;
        const data = await rawRequest<{ teams: { nodes: unknown[] } }>(query, {
          first: input?.first,
          filter: input?.filter,
          orderBy: input?.orderBy
        });
        return data.teams.nodes;
      }
    }),

    "linear.projects.list": tool({
      description: "List projects in Linear.",
      inputSchema: z
        .object({
          first: z.number().int().min(1).max(250).optional(),
          filter: filterSchema.optional(),
          orderBy: orderBySchema.optional()
        })
        .optional(),
      execute: async (input) => {
        const query = `
          query Projects($first: Int, $filter: ProjectFilter, $orderBy: ProjectOrderBy) {
            projects(first: $first, filter: $filter, orderBy: $orderBy) {
              nodes { id name state slug url }
            }
          }
        `;
        const data = await rawRequest<{ projects: { nodes: unknown[] } }>(query, {
          first: input?.first,
          filter: input?.filter,
          orderBy: input?.orderBy
        });
        return data.projects.nodes;
      }
    }),

    "linear.issues.list": tool({
      description: "List issues in Linear.",
      inputSchema: z
        .object({
          first: z.number().int().min(1).max(250).optional(),
          filter: filterSchema.optional(),
          orderBy: orderBySchema.optional()
        })
        .optional(),
      execute: async (input) => {
        const query = `
          query Issues($first: Int, $filter: IssueFilter, $orderBy: IssueOrderBy) {
            issues(first: $first, filter: $filter, orderBy: $orderBy) {
              nodes {
                id
                identifier
                title
                description
                priority
                url
                state { id name type }
                team { id key name }
                assignee { id name email }
              }
            }
          }
        `;
        const data = await rawRequest<{ issues: { nodes: unknown[] } }>(query, {
          first: input?.first,
          filter: input?.filter,
          orderBy: input?.orderBy
        });
        return data.issues.nodes;
      }
    }),

    "linear.issues.get": tool({
      description: "Get a single issue by id.",
      inputSchema: z.object({
        id: z.string()
      }),
      execute: async ({ id }) => {
        const query = `
          query Issue($id: String!) {
            issue(id: $id) {
              id
              identifier
              title
              description
              priority
              url
              state { id name type }
              team { id key name }
              assignee { id name email }
            }
          }
        `;
        const data = await rawRequest<{ issue: unknown }>(query, { id });
        return data.issue;
      }
    }),

    "linear.issues.create": tool({
      description: "Create an issue in Linear.",
      inputSchema: z
        .object({
          input: z
            .object({
              teamId: z.string(),
              title: z.string(),
              description: z.string().optional()
            })
            .passthrough()
        })
        .passthrough(),
      execute: async ({ input }) => {
        const mutation = `
          mutation IssueCreate($input: IssueCreateInput!) {
            issueCreate(input: $input) {
              success
              issue {
                id
                identifier
                title
                description
                priority
                url
              }
            }
          }
        `;
        const data = await rawRequest<{
          issueCreate: { success: boolean; issue: unknown };
        }>(mutation, { input });
        return data.issueCreate;
      }
    }),

    "linear.issues.update": tool({
      description: "Update an issue by id.",
      inputSchema: z
        .object({
          id: z.string(),
          input: z.record(z.any())
        })
        .passthrough(),
      execute: async ({ id, input }) => {
        const mutation = `
          mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
            issueUpdate(id: $id, input: $input) {
              success
              issue {
                id
                identifier
                title
                description
                priority
                url
              }
            }
          }
        `;
        const data = await rawRequest<{
          issueUpdate: { success: boolean; issue: unknown };
        }>(mutation, { id, input });
        return data.issueUpdate;
      }
    }),

    "linear.comments.create": tool({
      description: "Create a comment on an issue.",
      inputSchema: z
        .object({
          input: z
            .object({
              issueId: z.string(),
              body: z.string()
            })
            .passthrough()
        })
        .passthrough(),
      execute: async ({ input }) => {
        const mutation = `
          mutation CommentCreate($input: CommentCreateInput!) {
            commentCreate(input: $input) {
              success
              comment {
                id
                body
                url
                issue { id identifier title }
              }
            }
          }
        `;
        const data = await rawRequest<{
          commentCreate: { success: boolean; comment: unknown };
        }>(mutation, { input });
        return data.commentCreate;
      }
    }),

    "linear.users.me": tool({
      description: "Return the current user.",
      inputSchema: z.object({}).optional(),
      execute: async () => {
        const query = `
          query Viewer {
            viewer { id name email displayName }
          }
        `;
        const data = await rawRequest<{ viewer: unknown }>(query);
        return data.viewer;
      }
    })
  };
}
