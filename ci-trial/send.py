# the whole file as ONE request, the way the live query service sends it
import sys,psycopg2
c=psycopg2.connect(host='127.0.0.1',port=54322,user='postgres',password='postgres',dbname='postgres'); c.autocommit=True; k=c.cursor()
try:
    k.execute(open(sys.argv[1]).read()); print([x[0] for x in k.description] if k.description else None, k.fetchall() if k.description else '')
except psycopg2.Error as e: print('ERROR: '+str(e)[:4000])
