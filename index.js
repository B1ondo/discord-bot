require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
} = require('discord.js');

const fs = require('fs');
const path = require('path');

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

// =========================
// FILE DATI
// =========================
const dataFilePath = path.join(__dirname, 'data.json');

function creaDataFileSeManca() {
  if (!fs.existsSync(dataFilePath)) {
    fs.writeFileSync(
      dataFilePath,
      JSON.stringify({ numeroRichiesta: 1 }, null, 2),
      'utf8'
    );
  }
}

function leggiNumeroRichiesta() {
  creaDataFileSeManca();

  try {
    const rawData = fs.readFileSync(dataFilePath, 'utf8');
    const data = JSON.parse(rawData);

    if (typeof data.numeroRichiesta !== 'number' || data.numeroRichiesta < 1) {
      return 1;
    }

    return data.numeroRichiesta;
  } catch (error) {
    console.error('Errore lettura data.json:', error);
    return 1;
  }
}

function salvaNumeroRichiesta(numero) {
  try {
    fs.writeFileSync(
      dataFilePath,
      JSON.stringify({ numeroRichiesta: numero }, null, 2),
      'utf8'
    );
  } catch (error) {
    console.error('Errore salvataggio data.json:', error);
  }
}

function prendiENumeraRichiesta() {
  const numeroAttuale = leggiNumeroRichiesta();
  salvaNumeroRichiesta(numeroAttuale + 1);
  return numeroAttuale;
}

const commands = [
  new SlashCommandBuilder()
    .setName('annunci')
    .setDescription('Esegui questo comando per mandare un annuncio sul server.')
    .addChannelOption(option =>
      option
        .setName('canale')
        .setDescription('Seleziona il canale')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true))
    .addStringOption(option =>
      option
        .setName('messaggio')
        .setDescription('Scrivi il messaggio dell annuncio')
        .setRequired(true))
    .addStringOption(option =>
      option
        .setName('ping')
        .setDescription('Seleziona il ping')
        .addChoices(
          { name: '@everyone', value: '@everyone' },
          { name: '@here', value: '@here' },
          { name: 'Nessun ping', value: 'none' }
        )
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('richiesta-assunzione')
    .setDescription('Invia una richiesta di assunzione.')
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
  try {
    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );
    console.log('Comandi registrati');
  } catch (error) {
    console.error(error);
  }
})();

client.once('ready', () => {
  creaDataFileSeManca();
  console.log('Bot online!');
});

client.on('interactionCreate', async interaction => {
  try {
    // =========================
    // SLASH COMMANDS
    // =========================
    if (interaction.isChatInputCommand()) {

      // -------- /annunci --------
      if (interaction.commandName === 'annunci') {
        const ruoloRichiesto = 'Direzione';

        if (!interaction.member.roles.cache.some(role => role.name === ruoloRichiesto)) {
          return interaction.reply({
            content: '❌ Non hai il permesso di usare questo comando.',
            ephemeral: true
          });
        }

        const canale = interaction.options.getChannel('canale');
        const messaggio = interaction.options.getString('messaggio');
        const ping = interaction.options.getString('ping');

        const pingFinale = ping === 'none' ? '' : ping;

        const embed = new EmbedBuilder()
          .setTitle('📢 ANNUNCIO')
          .setColor('#2b2d31')
          .setDescription(messaggio)
          .setFooter({ text: `Annuncio inviato da ${interaction.user.username}` })
          .setTimestamp();

        await canale.send({
          content: pingFinale,
          embeds: [embed]
        });

        return interaction.reply({
          content: '✅ Annuncio inviato!',
          ephemeral: true
        });
      }

      // -------- /richiesta-assunzione --------
      if (interaction.commandName === 'richiesta-assunzione') {
        const ruoloRichiesto = 'Cittadino';

        if (!interaction.member.roles.cache.some(role => role.name === ruoloRichiesto)) {
          return interaction.reply({
            content: '❌ Non hai il permesso di usare questo comando.',
            ephemeral: true
          });
        }

        const modal = new ModalBuilder()
          .setCustomId('modal_richiesta_assunzione')
          .setTitle('Nuova Richiesta: Assunzione');

        const nomeRobloxInput = new TextInputBuilder()
          .setCustomId('nome_roblox')
          .setLabel('Nome Roblox:')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const curriculumInput = new TextInputBuilder()
          .setCustomId('curriculum_vitae')
          .setLabel('Curriculum Vitae (facoltativo):')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(false);

        const motivoInput = new TextInputBuilder()
          .setCustomId('motivo_assunzione')
          .setLabel('Motivo della Richiesta di assunzione:')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true);

        const firmaInput = new TextInputBuilder()
          .setCustomId('firma')
          .setLabel('Firma (in maiuscolo):')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(nomeRobloxInput),
          new ActionRowBuilder().addComponents(curriculumInput),
          new ActionRowBuilder().addComponents(motivoInput),
          new ActionRowBuilder().addComponents(firmaInput)
        );

        return interaction.showModal(modal);
      }
    }

    // =========================
    // MODALE RICHIESTA ASSUNZIONE
    // =========================
    if (interaction.isModalSubmit() && interaction.customId === 'modal_richiesta_assunzione') {
      const logsChannel = interaction.guild.channels.cache.find(
        ch => ch.name === 'logs-assunzioni' && ch.type === ChannelType.GuildText
      );

      const ruoloAssunzioni = interaction.guild.roles.cache.find(
        role => role.name === 'Addetto alle Assunzioni'
      );

      if (!logsChannel) {
        return interaction.reply({
          content: '❌ Canale "logs-assunzioni" non trovato.',
          ephemeral: true
        });
      }

      if (!ruoloAssunzioni) {
        return interaction.reply({
          content: '❌ Ruolo "Addetto alle Assunzioni" non trovato.',
          ephemeral: true
        });
      }

      const nomeRoblox = interaction.fields.getTextInputValue('nome_roblox');
      const curriculumVitae = interaction.fields.getTextInputValue('curriculum_vitae') || 'Non inserito';
      const motivoAssunzione = interaction.fields.getTextInputValue('motivo_assunzione');
      const firma = interaction.fields.getTextInputValue('firma');

      const richiestaId = prendiENumeraRichiesta();

      const embed = new EmbedBuilder()
        .setTitle('📋 Nuova Richiesta di Assunzione')
        .setColor('#2b2d31')
        .addFields(
          { name: 'Richiesta Numero', value: `#${richiestaId}`, inline: false },
          { name: 'Utente Discord', value: `${interaction.user} (${interaction.user.tag})`, inline: false },
          { name: 'Nome Roblox', value: nomeRoblox, inline: false },
          { name: 'Curriculum Vitae', value: curriculumVitae, inline: false },
          { name: 'Motivo della Richiesta di assunzione', value: motivoAssunzione, inline: false },
          { name: 'Firma', value: firma, inline: false }
        )
        .setFooter({ text: `Richiesta inviata da ${interaction.user.username}` })
        .setTimestamp();

      const buttons = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`accetta_assunzione_${richiestaId}_${interaction.user.id}`)
          .setLabel('Accetta')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`rifiuta_assunzione_${richiestaId}_${interaction.user.id}`)
          .setLabel('Rifiuta')
          .setStyle(ButtonStyle.Danger)
      );

      await logsChannel.send({
        content: `${ruoloAssunzioni} | Richiedente: ${interaction.user}`,
        embeds: [embed],
        components: [buttons]
      });

      return interaction.reply({
        content: '✅ Richiesta di assunzione inviata correttamente.',
        ephemeral: true
      });
    }

    // =========================
    // BOTTONE ACCETTA
    // =========================
    if (interaction.isButton() && interaction.customId.startsWith('accetta_assunzione_')) {
      const ruoloRichiesto = 'Addetto alle Assunzioni';

      if (!interaction.member.roles.cache.some(role => role.name === ruoloRichiesto)) {
        return interaction.reply({
          content: '❌ Non hai il permesso di usare questo pulsante.',
          ephemeral: true
        });
      }

      const parts = interaction.customId.split('_');
      const richiestaId = parts[2];
      const applicantId = parts[3];

      const modal = new ModalBuilder()
        .setCustomId(`modal_accetta_assunzione_${richiestaId}_${applicantId}`)
        .setTitle('Accetta Richiesta');

      const commentoInput = new TextInputBuilder()
        .setCustomId('commento_accettazione')
        .setLabel('Commento:')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(commentoInput)
      );

      return interaction.showModal(modal);
    }

    // =========================
    // BOTTONE RIFIUTA
    // =========================
    if (interaction.isButton() && interaction.customId.startsWith('rifiuta_assunzione_')) {
      const ruoloRichiesto = 'Addetto alle Assunzioni';

      if (!interaction.member.roles.cache.some(role => role.name === ruoloRichiesto)) {
        return interaction.reply({
          content: '❌ Non hai il permesso di usare questo pulsante.',
          ephemeral: true
        });
      }

      const parts = interaction.customId.split('_');
      const richiestaId = parts[2];
      const applicantId = parts[3];

      const modal = new ModalBuilder()
        .setCustomId(`modal_rifiuta_assunzione_${richiestaId}_${applicantId}`)
        .setTitle('Rifiuta Richiesta');

      const motivoInput = new TextInputBuilder()
        .setCustomId('motivo_rifiuto')
        .setLabel('Motivo del Rifiuto:')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(motivoInput)
      );

      return interaction.showModal(modal);
    }

    // =========================
    // MODALE ACCETTA
    // =========================
    if (interaction.isModalSubmit() && interaction.customId.startsWith('modal_accetta_assunzione_')) {
      const ruoloRichiesto = 'Addetto alle Assunzioni';

      if (!interaction.member.roles.cache.some(role => role.name === ruoloRichiesto)) {
        return interaction.reply({
          content: '❌ Non hai il permesso di usare questa azione.',
          ephemeral: true
        });
      }

      const parts = interaction.customId.split('_');
      const richiestaId = parts[3];
      const applicantId = parts[4];

      const esitiChannel = interaction.guild.channels.cache.find(
        ch => ch.name === 'esiti-assunzioni' && ch.type === ChannelType.GuildText
      );

      if (!esitiChannel) {
        return interaction.reply({
          content: '❌ Canale "esiti-assunzioni" non trovato.',
          ephemeral: true
        });
      }

      const commento = interaction.fields.getTextInputValue('commento_accettazione');

      const embed = new EmbedBuilder()
        .setTitle('✅ Esito Candidatura')
        .setColor('Green')
        .addFields(
          { name: 'Richiesta Numero', value: `#${richiestaId}`, inline: false },
          { name: 'Esito Candidatura', value: '✅ Accettato', inline: false },
          { name: 'Commento', value: commento, inline: false },
          { name: 'Visionata da', value: `${interaction.user}`, inline: false }
        )
        .setTimestamp();

      await esitiChannel.send({
        content: `<@${applicantId}>`,
        embeds: [embed]
      });

      return interaction.reply({
        content: '✅ Richiesta accettata e inviata in esiti-assunzioni.',
        ephemeral: true
      });
    }

    // =========================
    // MODALE RIFIUTA
    // =========================
    if (interaction.isModalSubmit() && interaction.customId.startsWith('modal_rifiuta_assunzione_')) {
      const ruoloRichiesto = 'Addetto alle Assunzioni';

      if (!interaction.member.roles.cache.some(role => role.name === ruoloRichiesto)) {
        return interaction.reply({
          content: '❌ Non hai il permesso di usare questa azione.',
          ephemeral: true
        });
      }

      const parts = interaction.customId.split('_');
      const richiestaId = parts[3];
      const applicantId = parts[4];

      const esitiChannel = interaction.guild.channels.cache.find(
        ch => ch.name === 'esiti-assunzioni' && ch.type === ChannelType.GuildText
      );

      if (!esitiChannel) {
        return interaction.reply({
          content: '❌ Canale "esiti-assunzioni" non trovato.',
          ephemeral: true
        });
      }

      const motivoRifiuto = interaction.fields.getTextInputValue('motivo_rifiuto');

      const embed = new EmbedBuilder()
        .setTitle('❌ Esito Candidatura')
        .setColor('Red')
        .addFields(
          { name: 'Richiesta Numero', value: `#${richiestaId}`, inline: false },
          { name: 'Esito Candidatura', value: '❌ Rifiutato', inline: false },
          { name: 'Motivo del Rifiuto', value: motivoRifiuto, inline: false },
          { name: 'Visionata da', value: `${interaction.user}`, inline: false }
        )
        .setTimestamp();

      await esitiChannel.send({
        content: `<@${applicantId}>`,
        embeds: [embed]
      });

      return interaction.reply({
        content: '✅ Richiesta rifiutata e inviata in esiti-assunzioni.',
        ephemeral: true
      });
    }

  } catch (error) {
    console.error(error);

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({
        content: '❌ C’è stato un errore durante l’esecuzione del comando.',
        ephemeral: true
      }).catch(() => {});
    } else {
      await interaction.reply({
        content: '❌ C’è stato un errore durante l’esecuzione del comando.',
        ephemeral: true
      }).catch(() => {});
    }
  }
});

client.login(process.env.TOKEN);
