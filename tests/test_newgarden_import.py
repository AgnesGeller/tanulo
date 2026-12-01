import importlib.util
from pathlib import Path
import unittest

SPEC=importlib.util.spec_from_file_location('newgarden',Path(__file__).parents[1]/'scripts/collect_newgarden.py')
module=importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


class NewGardenImportTests(unittest.TestCase):
    def test_separate_latin_and_hungarian_names_and_keep_cultivar(self):
        source='''<div id="prodPanelRowN1"><a href="https://webshop.newgarden.hu/a-n1">
        <h6><span class="prodNameFirst">Acer palmatum 'Orange Dream'</span>
        <span class="prodNameSecond">Japán juhar</span></h6></a></div>
        <a onClick="turn_Page('20','bottom')">20</a>'''
        rows,pages=module.catalog_page(source)
        self.assertEqual(pages,20)
        self.assertEqual(rows[0]['names'],["Acer palmatum 'Orange Dream'",'Japán juhar'])
        self.assertTrue(rows[0]['isPlant'])

    def test_no_invented_latin_name_for_seed_mix(self):
        rows,_=module.catalog_page('''<div id="prodPanelRowB1"><a href="https://webshop.newgarden.hu/fumag">
        <h6><span class="prodNameFirst">Fűmagkeverék 1 kg</span></h6></a>
        <a onClick="turn_Page('1','bottom')">1</a>''')
        self.assertFalse(rows[0]['isPlant'])

    def test_attributes_only_no_price_packaging_or_related_product_image(self):
        source='''<a href="https://webshop.newgarden.hu/kepek/nagy/a.jpg"><img></a>
        <h3><span class="prodNameFirst">Japán juhar</span><span class="prodNameSecond">Acer palmatum</span></h3>
        <div id="tab-pane-1">Szöveges leírás</div>
        <div id="tab-pane-2"><table><tr><td>Fényigény:</td><th>Félárnyékba</th></tr></table></div>
        <table><tr><td>Méret</td><td>2 liter</td><td>9000 Ft</td></tr></table>
        <img src="https://webshop.newgarden.hu/kepek/normal/masik.jpg">'''
        plant=module.plant_page(source,'https://webshop.newgarden.hu/a-n1')
        self.assertEqual(plant['name'],'Japán juhar')
        self.assertEqual(plant['latin'],'Acer palmatum')
        self.assertEqual(plant['facts'],[{'label':'Fényigény','value':'Félárnyékba'}])
        self.assertTrue(plant['imageUrl'].endswith('/a.jpg'))
        self.assertNotIn('9000',str(plant))

    def test_missing_plant_names_or_changed_list_structure_fail_closed(self):
        with self.assertRaises(ValueError):module.plant_page('<h3>Bejelentkezés</h3>','https://webshop.newgarden.hu/a')
        with self.assertRaises(ValueError):module.catalog_page('<html>Hiba</html>')

    def test_other_websites_and_disallowed_paths_are_rejected_without_fetch(self):
        fetcher=module.Fetcher()
        for url in ['https://example.com/a','http://webshop.newgarden.hu/a','https://webshop.newgarden.hu/cgi-bin/a']:
            with self.assertRaises(ValueError):fetcher.fetch(url)


if __name__=='__main__':unittest.main()
