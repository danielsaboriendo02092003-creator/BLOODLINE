import { SlashCommandBuilder, PermissionFlagsBits, PermissionsBitField, ChannelType, MessageFlags } from 'discord.js';
import { logEvent } from '../../utils/moderation.js';
import { logger } from '../../utils/logger.js';
import { getColor } from '../../config/bot.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { replyUserError, ErrorTypes } from '../../utils/errorHandler.js';

export default {
	data: new SlashCommandBuilder()
		.setName('purge')
		.setDescription('Delete a specific amount of messages')
		.addIntegerOption(option =>
			option.setName('amount')
				.setDescription('Number of messages (1‑100)')
				.setRequired(true))
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
	category: "moderation",
	abuseProtection: { maxAttempts: 5, windowMs: 60_000 },

	async execute(interaction, config, client) {
		const deferSuccess = await InteractionHelper.safeDefer(interaction, {
			flags: MessageFlags.Ephemeral,
		});
		if (!deferSuccess) {
			logger.warn('Purge interaction defer failed', {
				userId: interaction.user.id,
				guildId: interaction.guildId,
				commandName: 'purge'
			});
			return;
		}

		const amount = interaction.options.getInteger('amount');
		const channel = interaction.channel;

		if (!channel) {
			return await replyUserError(interaction, {
				type: ErrorTypes.VALIDATION,
				message: '❌ Cannot find the target channel!'
			});
		}

		if (amount < 1 || amount > 100) {
			return await replyUserError(interaction, {
				type: ErrorTypes.VALIDATION,
				message: 'Please specify a number between 1 and 100'
			});
		}

		try {
			const fetched = await channel.messages.fetch({ limit: amount });
			const deleted = await channel.bulkDelete(fetched, true);

			await logEvent({
				client,
				guild: interaction.guild,
				event: {
					action: "Messages Purged",
					target: `${channel} (${deleted.size} messages)`,
					executor: `${interaction.user.tag} (${interaction.user.id})`,
					reason: `Deleted ${deleted.size} messages`,
					metadata: {
						channelId: channel.id,
						messagesDeleted: deleted.size,
						requestedAmount: amount,
						moderatorId: interaction.user.id
					}
				}
			});

			await InteractionHelper.safeEditReply(interaction, {
				embeds: [
					{
						title: "Messages Purged",
						description: `Deleted **${deleted.size}** messages in ${channel}.`,
						color: await getColor('success')
					}
				]
			});

		} catch (err) {
			logger.error("PURGE COMMAND ERROR:", err);
			return await replyUserError(interaction, {
				type: ErrorTypes.GENERIC,
				message: "❌ Failed to delete messages! Note: Messages older than 14 days cannot be deleted."
			});
		}
	}
};
            
