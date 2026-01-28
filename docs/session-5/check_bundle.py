import requests
import re

resp = requests.get('https://www.academixy.com/')
match = re.search(r'src="[^"]*index-([^"]+)\.js"', resp.text)
print('Bundle loaded:', match.group(1) if match else 'Not found')
print('Index.html size:', len(resp.text))
