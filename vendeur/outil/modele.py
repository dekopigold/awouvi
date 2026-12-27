"""Fabrique public/classeur-modele.xlsx (pip install openpyxl, puis python3 outil/modele.py).

openpyxl écrit les feuilles, ce script ajoute la requête Power Query qui lit /api/journal.
La structure de la requête suit @microsoft/connected-workbooks (format MS-QDEFF).
Le zip n'est pas compressé et la clé a une longueur fixe : public/classeur.js la remplace
dans le navigateur au moment du téléchargement. Aucune vraie clé n'est écrite ici.
"""
import base64
import io
import struct
import sys
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.drawing.line import LineProperties
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

ADRESSE = 'https://vendeur.awouvi.pierredegboevi.com/api/journal'
CLE = 'CLE-' * 8
COLONNES = [  # nom, type Power Query, largeur, format
    ('Date', 'type datetime', 17, 'dd/mm/yyyy hh:mm'), ('Qui', 'type text', 10, None),
    ('Activité', 'type text', 24, None), ('Boutique', 'type text', 24, None),
    ('Article', 'type text', 32, None), ('Taille', 'type text', 9, None),
    ('Nombre', 'Int64.Type', 10, '#,##0'), ('Montant', 'Int64.Type', 14, '#,##0" F"'),
    ('Commande', 'type text', 13, None), ('Détail', 'type text', 50, None),
]
BLEU = '1540B8'
GRIS = '5A6172'


# ---------- Feuilles ----------
def somme(activite, debut, fin=None, colonne='Nombre'):
    borne = f',Journal[Date],"<"&{fin}' if fin else ''
    return f'=SUMIFS(Journal[{colonne}],Journal[Activité],"{activite}",Journal[Date],">="&{debut}{borne})'


def commandes(debut, fin=None):
    # Une commande de trois articles a trois lignes, K7P2M-1 à K7P2M-3 : on compte les premières.
    borne = f',Journal[Date],"<"&{fin}' if fin else ''
    return f'=COUNTIFS(Journal[Commande],"*-1",Journal[Date],">="&{debut}{borne})'


def entete(feuille, ligne, titres):
    for i, t in enumerate(titres, 1):
        c = feuille.cell(ligne, i, t)
        c.font = Font(name='Calibri', bold=True, color='FFFFFF')
        c.fill = PatternFill('solid', fgColor=BLEU)
        c.alignment = Alignment(horizontal='left' if i == 1 else 'right')


def feuilles(lignes=()):
    wb = Workbook()
    r = wb.active
    r.title = 'Résumé'
    r.sheet_view.showGridLines = False
    r['A1'] = 'Awouvi, activité du site'
    r['A1'].font = Font(name='Calibri', size=18, bold=True, color=BLEU)
    r['A2'] = 'Première ouverture : « Activer la modification », puis « Activer le contenu », puis accès « Anonyme » et « Se connecter ».'
    r['A2'].font = Font(name='Calibri', color=GRIS)
    entete(r, 4, ['', "Aujourd'hui", '7 derniers jours', '30 derniers jours', 'Depuis le début'])
    r['A5'] = 'Depuis le'
    for c, f in zip('BCDE', ['=TODAY()', '=TODAY()-6', '=TODAY()-29', '=MIN(Journal[Date])']):
        r[f'{c}5'] = f
        r[f'{c}5'].number_format = 'dd/mm/yyyy;;'
    for c in 'ABCDE':
        r[f'{c}5'].font = Font(name='Calibri', color=GRIS)
    mesures = [
        ('Visites', lambda d: somme('Visite', d)),
        ('Articles vus', lambda d: somme('Article vu', d)),
        ('Ajouts au panier', lambda d: somme('Ajout au panier', d)),
        ('Commandes ouvertes sur WhatsApp', commandes),
        ('Pièces commandées', lambda d: somme('Commande', d)),
        ('Montant commandé', lambda d: somme('Commande', d, colonne='Montant')),
        ('Articles ajoutés par les boutiques', lambda d: somme('Article ajouté', d)),
        ('Stocks changés', lambda d: somme('Stock changé', d)),
    ]
    for i, (nom, f) in enumerate(mesures, 6):
        r.cell(i, 1, nom)
        for j, c in enumerate('BCDE', 2):
            x = r.cell(i, j, f(f'{c}$5'))
            x.number_format = '#,##0" F"' if nom.startswith('Montant') else '#,##0'
    r['A14'] = 'Une commande compte quand le client ouvre WhatsApp. Seule votre conversation WhatsApp dit si le message est parti.'
    r['A14'].font = Font(name='Calibri', color=GRIS, italic=True)

    r['A16'] = 'Les 14 derniers jours'
    r['A16'].font = Font(name='Calibri', size=13, bold=True, color=BLEU)
    entete(r, 17, ['Jour', 'Visites', 'Articles vus', 'Commandes', 'Montant'])
    for i in range(14):
        n = 18 + i
        r[f'A{n}'] = f'=TODAY()-{13 - i}' if i < 13 else '=TODAY()'
        r[f'A{n}'].number_format = 'dd/mm'
        r[f'A{n}'].alignment = Alignment(horizontal='left')
        d, f = f'$A{n}', f'$A{n}+1'
        r[f'B{n}'] = somme('Visite', d, f)
        r[f'C{n}'] = somme('Article vu', d, f)
        r[f'D{n}'] = commandes(d, f)
        r[f'E{n}'] = somme('Commande', d, f, 'Montant')
        r[f'E{n}'].number_format = '#,##0" F"'
    for c, l in zip('ABCDE', [36, 17, 17, 18, 18]):
        r.column_dimensions[c].width = l
    for colonne, titre, place in [(2, 'Visites par jour', 'G4'), (4, 'Commandes par jour', 'G19')]:
        g = BarChart()
        g.title = titre
        g.legend = None
        g.gapWidth = 40
        g.height, g.width = 7, 15
        g.add_data(Reference(r, min_col=colonne, min_row=17, max_row=31), titles_from_data=True)
        g.set_categories(Reference(r, min_col=1, min_row=18, max_row=31))
        g.series[0].graphicalProperties.solidFill = BLEU
        g.x_axis.number_format = 'dd/mm'
        g.x_axis.delete = g.y_axis.delete = False
        g.y_axis.scaling.min = 0
        g.y_axis.number_format = '0'
        g.y_axis.majorGridlines.spPr = GraphicalProperties(ln=LineProperties(solidFill='D9DCE5'))
        r.add_chart(g, place)
    r.page_setup.orientation = 'landscape'
    r.page_setup.fitToHeight = 0
    r.sheet_properties.pageSetUpPr.fitToPage = True

    j = wb.create_sheet('Journal')
    j.append([c[0] for c in COLONNES])
    for ligne in lignes:
        j.append(ligne)
    fin = max(2, len(lignes) + 1)
    for i, (_, _, largeur, forme) in enumerate(COLONNES, 1):
        d = j.column_dimensions[get_column_letter(i)]
        d.width = largeur
        if forme:
            d.number_format = forme
            for n in range(2, fin + 1):
                j.cell(n, i).number_format = forme
    j.freeze_panes = 'A2'
    t = Table(displayName='Journal', ref=f'A1:J{fin}')
    t.tableStyleInfo = TableStyleInfo(name='TableStyleMedium2', showRowStripes=True)
    j.add_table(t)
    wb.calculation.fullCalcOnLoad = True
    return wb


# ---------- Requête Power Query ----------
XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
PRINCIPAL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
LIENS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PAQUET = 'http://schemas.openxmlformats.org/package/2006'
XSD = 'xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"'
UTF8 = '\ufeff<?xml version="1.0" encoding="utf-8"?>'
# Signature liée à un compte Windows : Excel la remplace par la sienne au premier enregistrement.
SIGNATURE = base64.b64decode('AQAAANCMnd8BFdERjHoAwE/Cl+sBAAAAbOqSUq78gUaJQ0xHGPW6/gAAAAACAAAAAAADZgAAwAAAABAAAADNgAaq5FB1iyI7rZsE/GksAAAAAASAAACgAAAAEAAAAAfvuKZNnN/J5fgfAkNcUPJQAAAAg04IFU13XHotXQOEKUthDN4/cw8bi0Tsz3BflZQ90zh7nHVIpZ31RohYEY+qA6YWrRE8HMIJD/sVweE4sW2Lw6fdMp+2oxRW1QR+NbMSvhMUAAAA51MD4/KGQznLGggJWdgpaPFUDJs=')


def zipper(fichiers):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w', zipfile.ZIP_STORED) as z:
        for nom, contenu in fichiers.items():
            i = zipfile.ZipInfo(nom, (2026, 1, 1, 0, 0, 0))
            z.writestr(i, contenu if isinstance(contenu, bytes) else contenu.encode())
    return b.getvalue()


def requete():
    noms = ', '.join(f'"{c[0]}"' for c in COLONNES)
    types = ', '.join(f'{{"{c[0]}", {c[1]}}}' for c in COLONNES)
    m = f'''section Section1;

shared Journal = let
    Source = Json.Document(Web.Contents("{ADRESSE}", [Headers = [#"x-awouvi-cle" = "{CLE}"]]), 65001),
    Lignes = #table({{{noms}}}, Source),
    Types = Table.TransformColumnTypes(Lignes, {{{types}}}, "en-US")
in
    Types;'''
    paquet = zipper({
        'Config/Package.xml': f'{UTF8}<Package {XSD}><Version>2.99.202.0</Version><MinVersion>2.21.0.0</MinVersion><Culture>en-US</Culture></Package>',
        '[Content_Types].xml': f'{UTF8}<Types xmlns="{PAQUET}/content-types"><Default Extension="xml" ContentType="text/xml" /><Default Extension="m" ContentType="application/x-ms-m" /></Types>',
        'Formulas/Section1.m': m,
    })
    droits = f'{UTF8}<PermissionList {XSD}><CanEvaluateFuturePackages>false</CanEvaluateFuturePackages><FirewallEnabled>true</FirewallEnabled></PermissionList>'.encode()
    entrees = {
        'IsPrivate': 'l0', 'FillEnabled': 'l1', 'FillObjectType': 'sTable', 'FillToDataModelEnabled': 'l0',
        'BufferNextRefresh': 'l1', 'ResultType': 'sTable', 'NameUpdatedAfterFill': 'l0',
        'NavigationStepName': 'sNavigation', 'FillTarget': 'sJournal', 'FilledCompleteResultToWorksheet': 'l1',
        'AddedToDataModel': 'l0',
    }
    stables = ''.join(f'<Entry Type="{k}" Value="{v}"/>' for k, v in entrees.items())
    element = '<Item><ItemLocation><ItemType>Formula</ItemType><ItemPath>Section1/Journal{}</ItemPath></ItemLocation>{}</Item>'
    fiche = (
        f'<?xml version="1.0" encoding="utf-8"?><LocalPackageMetadataFile {XSD}><Items>'
        '<Item><ItemLocation><ItemType>AllFormulas</ItemType><ItemPath/></ItemLocation><StableEntries/></Item>'
        + element.format('', f'<StableEntries>{stables}</StableEntries>')
        + ''.join(element.format(f'/{e}', '<StableEntries/>') for e in ('Source', 'Lignes', 'Types'))
        + '</Items></LocalPackageMetadataFile>'
    ).encode()
    vide = zipper({})
    infos = struct.pack('<II', 0, len(fiche)) + fiche + struct.pack('<I', len(vide)) + vide
    brut = struct.pack('<I', 0) + b''.join(struct.pack('<I', len(p)) + p for p in (paquet, droits, infos, SIGNATURE))
    corps = f'<?xml version="1.0" encoding="utf-16"?><DataMashup xmlns="http://schemas.microsoft.com/DataMashup">{base64.b64encode(brut).decode()}</DataMashup>'
    return b'\xff\xfe' + corps.encode('utf-16-le')


def relier(xlsx):
    """Ajoute au fichier d'openpyxl la requête, sa connexion et son lien avec le tableau Journal."""
    with zipfile.ZipFile(io.BytesIO(xlsx)) as z:
        f = {n: z.read(n) for n in z.namelist()}

    def remplacer(nom, avant, apres):
        t = f[nom].decode()
        assert t.count(avant) == 1, (nom, avant)
        f[nom] = t.replace(avant, apres).encode()

    ref = 'A1:J2'
    f['xl/tables/table1.xml'] = (
        f'{XML}<table xmlns="{PRINCIPAL}" id="1" name="Journal" displayName="Journal" ref="{ref}" tableType="queryTable" totalsRowShown="0">'
        f'<autoFilter ref="{ref}"/><tableColumns count="{len(COLONNES)}">'
        + ''.join(f'<tableColumn id="{i}" name="{c[0]}" uniqueName="{i}" queryTableFieldId="{i}"/>' for i, c in enumerate(COLONNES, 1))
        + '</tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>')
    f['xl/tables/_rels/table1.xml.rels'] = f'{XML}<Relationships xmlns="{PAQUET}/relationships"><Relationship Id="rId1" Type="{LIENS}/queryTable" Target="../queryTables/queryTable1.xml"/></Relationships>'
    f['xl/queryTables/queryTable1.xml'] = (
        f'{XML}<queryTable xmlns="{PRINCIPAL}" name="ExternalData_1" connectionId="1" autoFormatId="16" applyNumberFormats="0" applyBorderFormats="0" '
        'applyFontFormats="0" applyPatternFormats="0" applyAlignmentFormats="0" applyWidthHeightFormats="0" adjustColumnWidth="0" refreshOnLoad="1">'
        f'<queryTableRefresh nextId="{len(COLONNES) + 1}"><queryTableFields count="{len(COLONNES)}">'
        + ''.join(f'<queryTableField id="{i}" name="{c[0]}" tableColumnId="{i}"/>' for i, c in enumerate(COLONNES, 1))
        + '</queryTableFields></queryTableRefresh></queryTable>')
    source = escape('Provider=Microsoft.Mashup.OleDb.1;Data Source=$Workbook$;Location="Journal";', {'"': '&quot;'})
    f['xl/connections.xml'] = (
        f'{XML}<connections xmlns="{PRINCIPAL}"><connection id="1" keepAlive="1" name="Query - Journal" '
        'description="Journal d\'Awouvi" type="5" refreshedVersion="7" background="1" saveData="1" refreshOnLoad="1" interval="30">'
        f'<dbPr connection="{source}" command="SELECT * FROM [Journal]"/></connection></connections>')
    f['customXml/item1.xml'] = requete()
    f['customXml/itemProps1.xml'] = (
        '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<ds:datastoreItem ds:itemID="{778D1FE9-245E-4675-8659-7A4A9BE6BBE0}" '
        'xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs>'
        '<ds:schemaRef ds:uri="http://schemas.microsoft.com/DataMashup"/></ds:schemaRefs></ds:datastoreItem>')
    f['customXml/_rels/item1.xml.rels'] = f'{XML}<Relationships xmlns="{PAQUET}/relationships"><Relationship Id="rId1" Type="{LIENS}/customXmlProps" Target="itemProps1.xml"/></Relationships>'

    remplacer('xl/_rels/workbook.xml.rels', '</Relationships>',
              f'<Relationship Id="rIdConnexions" Type="{LIENS}/connections" Target="connections.xml"/>'
              f'<Relationship Id="rIdRequete" Type="{LIENS}/customXml" Target="../customXml/item1.xml"/></Relationships>')
    type_ = 'application/vnd.openxmlformats-officedocument.'
    remplacer('[Content_Types].xml', '</Types>',
              f'<Override PartName="/xl/connections.xml" ContentType="{type_}spreadsheetml.connections+xml"/>'
              f'<Override PartName="/xl/queryTables/queryTable1.xml" ContentType="{type_}spreadsheetml.queryTable+xml"/>'
              f'<Override PartName="/customXml/itemProps1.xml" ContentType="{type_}customXmlProperties+xml"/></Types>')
    remplacer('xl/workbook.xml', '<definedNames/>', "<definedNames><definedName name=\"ExternalData_1\" localSheetId=\"1\" hidden=\"1\">Journal!$A$1:$J$2</definedName></definedNames>")
    # [Content_Types].xml d'abord, comme l'attend Excel.
    return zipper(dict(sorted(f.items(), key=lambda x: x[0] != '[Content_Types].xml')))


if __name__ == '__main__':
    b = io.BytesIO()
    feuilles().save(b)
    sortie = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent.parent / 'public' / 'classeur-modele.xlsx'
    sortie.write_bytes(relier(b.getvalue()))
    print(sortie, sortie.stat().st_size, 'octets')
