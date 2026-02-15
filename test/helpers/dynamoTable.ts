import { DynamoDB } from "@aws-sdk/client-dynamodb";

const dynamoCleanup = async (tableName: string) => {
	const dynamodb = new DynamoDB({
		endpoint: process.env.LOCALSTACK_ENDPOINT,
	});
	const scanResult = await dynamodb.scan({
		TableName: tableName,
	});
	if (scanResult.Items && scanResult.Items.length > 0) {
		const deleteRequests = scanResult.Items.map((item) => ({
			DeleteRequest: {
				Key: {
					pk: item.pk,
					sk: item.sk,
				},
			},
		}));
		// BatchWriteItem supports max 25 items
		for (let i = 0; i < deleteRequests.length; i += 25) {
			const batch = deleteRequests.slice(i, i + 25);
			await dynamodb.batchWriteItem({
				RequestItems: {
					[tableName]: batch,
				},
			});
		}
	}
};

export { dynamoCleanup };
