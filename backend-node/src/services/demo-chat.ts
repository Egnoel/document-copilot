export function generateDemoReply(message: string) {
    return {
        text: `
This is a demo response.

You asked:
"${message}"

In the production version, this answer would be generated using OpenAI with document retrieval and citations.
        `.trim(),

        citations: [
            {
                id: "1",
                source: "demo-document.pdf",
                snippet: "Example citation from a source document."
            }
        ],
    };
}